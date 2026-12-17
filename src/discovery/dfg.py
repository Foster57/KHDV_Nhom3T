
from pathlib import Path

import duckdb
import pandas as pd
import plotly.graph_objects as go


# ==========================================
# CONFIGURATION
# ==========================================

INPUT_PATH = Path("data/processed/event_log.parquet")

OUTPUT_DIR = Path("data/processed/discovery")
TEMP_DIR = Path("data/interim/duckdb_dfg_tmp")

MEMORY_LIMIT = "8GB"
THREADS = 4

MAX_GAP_SECONDS = 1800


# ==========================================
# UTILITIES
# ==========================================

def sql_path(path: Path) -> str:
    return (
        str(path.resolve())
        .replace("\\", "/")
        .replace("'", "''")
    )


def export_csv(con, query: str, output_path: Path):
    output = sql_path(output_path)

    con.execute(f"""
        COPY ({query})
        TO '{output}'
        (HEADER, DELIMITER ',')
    """)


def get_event_log_summary(con):
    return con.execute("""
        SELECT
            COUNT(*) AS total_events,
            COUNT(DISTINCT user_session) AS total_cases,
            COUNT(DISTINCT event_type) AS total_activities
        FROM events
    """).fetchdf()


# ==========================================
# EVENT LOG
# ==========================================

def create_event_view(con):

    input_file = sql_path(INPUT_PATH)

    con.execute(f"""
        CREATE VIEW events AS
        SELECT
            user_session,
            event_time,
            event_type,
            product_id
        FROM read_parquet('{input_file}')
        WHERE
            user_session IS NOT NULL
            AND event_time IS NOT NULL
            AND event_type IS NOT NULL
    """)


# ==========================================
# NODE STATISTICS
# ==========================================

def build_nodes_query():

    return """
        SELECT
            event_type AS activity,

            COUNT(*) AS frequency,

            COUNT(DISTINCT user_session) AS sessions

        FROM events

        GROUP BY event_type

        ORDER BY frequency DESC
    """


# ==========================================
# START ACTIVITIES
# ==========================================

def build_start_activities_query():

    return """
        WITH ranked AS (
            SELECT
                user_session,
                event_type,

                ROW_NUMBER() OVER (
                    PARTITION BY user_session
                    ORDER BY
                        event_time,
                        event_type,
                        product_id
                ) AS position

            FROM events
        )

        SELECT
            event_type AS activity,
            COUNT(*) AS frequency

        FROM ranked

        WHERE position = 1

        GROUP BY event_type

        ORDER BY frequency DESC
    """


# ==========================================
# END ACTIVITIES
# ==========================================

def build_end_activities_query():

    return """
        WITH ranked AS (
            SELECT
                user_session,
                event_type,

                ROW_NUMBER() OVER (
                    PARTITION BY user_session
                    ORDER BY
                        event_time DESC,
                        event_type DESC,
                        product_id DESC
                ) AS position

            FROM events
        )

        SELECT
            event_type AS activity,
            COUNT(*) AS frequency

        FROM ranked

        WHERE position = 1

        GROUP BY event_type

        ORDER BY frequency DESC
    """


# ==========================================
# DIRECTLY-FOLLOWS GRAPH
# ==========================================

def build_edges_query():

    return f"""
        WITH ordered AS (

            SELECT
                user_session,

                event_type AS source,

                LEAD(event_type) OVER (
                    PARTITION BY user_session
                    ORDER BY
                        event_time,
                        event_type,
                        product_id
                ) AS target,

                event_time AS source_time,

                LEAD(event_time) OVER (
                    PARTITION BY user_session
                    ORDER BY
                        event_time,
                        event_type,
                        product_id
                ) AS target_time

            FROM events
        ),

        transitions AS (

            SELECT
                source,
                target,

                DATE_DIFF(
                    'second',
                    source_time,
                    target_time
                ) AS gap_seconds

            FROM ordered

            WHERE target IS NOT NULL
        )

        SELECT
            source,
            target,

            COUNT(*) AS frequency,

            ROUND(
                AVG(gap_seconds), 2
            ) AS avg_gap_seconds,

            MEDIAN(gap_seconds)
                AS median_gap_seconds,

            QUANTILE_CONT(
                gap_seconds, 0.90
            ) AS p90_gap_seconds,

            MIN(gap_seconds)
                AS min_gap_seconds,

            MAX(gap_seconds)
                AS max_gap_seconds,

            COUNT(*) FILTER (
                WHERE gap_seconds <= {MAX_GAP_SECONDS}
            ) AS transitions_within_threshold

        FROM transitions

        GROUP BY source, target

        ORDER BY frequency DESC
    """


# ==========================================
# PROCESS SUMMARY
# ==========================================

def build_summary(con):

    summary = get_event_log_summary(con)

    total_transitions = con.execute("""
        SELECT COUNT(*)
        FROM (
            SELECT
                LEAD(event_type) OVER (
                    PARTITION BY user_session
                    ORDER BY
                        event_time,
                        event_type,
                        product_id
                ) AS next_event

            FROM events
        )
        WHERE next_event IS NOT NULL
    """).fetchone()[0]

    summary["total_transitions"] = total_transitions

    summary["max_gap_seconds"] = MAX_GAP_SECONDS

    summary.to_csv(
        OUTPUT_DIR / "dfg_summary.csv",
        index=False
    )


# ==========================================
# VISUALIZATION
# ==========================================

def create_dfg_visualization(nodes, edges):

    activities = nodes["activity"].tolist()

    activity_index = {
        activity: index
        for index, activity in enumerate(activities)
    }

    sources = [
        activity_index[source]
        for source in edges["source"]
    ]

    targets = [
        activity_index[target]
        for target in edges["target"]
    ]

    fig = go.Figure(
        data=[
            go.Sankey(

                arrangement="snap",

                node=dict(
                    pad=25,
                    thickness=22,
                    label=activities,

                    hovertemplate=(
                        "Activity: %{label}"
                        "<extra></extra>"
                    )
                ),

                link=dict(
                    source=sources,
                    target=targets,

                    value=edges["frequency"].tolist(),

                    customdata=[
                        (
                            f"Frequency: {int(row.frequency):,}"
                            f"<br>Average gap: "
                            f"{row.avg_gap_seconds:,.2f} seconds"
                        )
                        for row in edges.itertuples()
                    ],

                    hovertemplate=(
                        "%{source.label} → %{target.label}"
                        "<br>%{customdata}"
                        "<extra></extra>"
                    )
                )
            )
        ]
    )

    fig.update_layout(
        title="FlowMetrics - Directly Follows Graph",
        font_size=13,
        height=700,
        autosize=True
    )

    fig.write_html(
        str(OUTPUT_DIR / "dfg_visualization.html"),
        include_plotlyjs=True
    )


# ==========================================
# MAIN PIPELINE
# ==========================================

def build_dfg():

    if not INPUT_PATH.exists():
        raise FileNotFoundError(
            f"Event log not found: {INPUT_PATH}"
        )

    if MAX_GAP_SECONDS < 0:
        raise ValueError(
            "MAX_GAP_SECONDS must be non-negative"
        )

    OUTPUT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    TEMP_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    con = duckdb.connect()

    try:

        con.execute(
            f"SET memory_limit = '{MEMORY_LIMIT}'"
        )

        con.execute(
            f"SET threads = {THREADS}"
        )

        con.execute(
            f"SET temp_directory = '{sql_path(TEMP_DIR)}'"
        )

        # STEP 1
        print("\nSTEP 1: Loading Event Log...")

        create_event_view(con)

        summary = get_event_log_summary(con)

        total_events = int(
            summary.iloc[0]["total_events"]
        )

        if total_events == 0:
            raise ValueError(
                "Event log contains no valid events."
            )

        print(summary.to_string(index=False))

        # STEP 2
        print("\nSTEP 2: Building Activity Statistics...")

        export_csv(
            con,
            build_nodes_query(),
            OUTPUT_DIR / "dfg_nodes.csv"
        )

        # STEP 3
        print("\nSTEP 3: Discovering Start Activities...")

        export_csv(
            con,
            build_start_activities_query(),
            OUTPUT_DIR / "dfg_start_activities.csv"
        )

        # STEP 4
        print("\nSTEP 4: Discovering End Activities...")

        export_csv(
            con,
            build_end_activities_query(),
            OUTPUT_DIR / "dfg_end_activities.csv"
        )

        # STEP 5
        print("\nSTEP 5: Discovering DFG Edges...")

        export_csv(
            con,
            build_edges_query(),
            OUTPUT_DIR / "dfg_edges.csv"
        )

        # STEP 6
        print("\nSTEP 6: Building Process Summary...")

        build_summary(con)

        # STEP 7
        print("\nSTEP 7: Creating Visualization...")

        nodes = pd.read_csv(
            OUTPUT_DIR / "dfg_nodes.csv"
        )

        edges = pd.read_csv(
            OUTPUT_DIR / "dfg_edges.csv"
        )

        create_dfg_visualization(
            nodes,
            edges
        )

        # FINISH
        print("\n" + "=" * 50)
        print("DFG COMPLETED SUCCESSFULLY")
        print("=" * 50)

        print("\nGenerated files:")

        for file in sorted(OUTPUT_DIR.iterdir()):
            if file.is_file():
                print(f" - {file.name}")

    finally:
        con.close()


if __name__ == "__main__":
    build_dfg()
