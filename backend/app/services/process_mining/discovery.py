
from pathlib import Path

import duckdb

from app.services.dataset_service import detect_columns


# =========================================================
# CONFIGURATION
# =========================================================

STORAGE_DIR = (
    Path(__file__).resolve().parents[3] / "storage"
)

MEMORY_LIMIT = "8GB"
THREADS = 4
MAX_GAP_SECONDS = 1800


# =========================================================
# UTILITIES
# =========================================================

def sql_path(path: Path) -> str:
    return (
        str(path.resolve())
        .replace("\\", "/")
        .replace("'", "''")
    )


def sql_identifier(name: str) -> str:
    return '"' + str(name).replace('"', '""') + '"'


def export_csv(con, query: str, output_path: Path):
    output_path.parent.mkdir(parents=True, exist_ok=True)

    con.execute(f"""
        COPY ({query})
        TO '{sql_path(output_path)}'
        (HEADER, DELIMITER ',')
    """)


def fetch_records(con, query: str) -> list[dict]:
    cursor = con.execute(query)
    columns = [item[0] for item in cursor.description]

    return [
        dict(zip(columns, row))
        for row in cursor.fetchall()
    ]


# =========================================================
# EVENT LOG LOADING
# =========================================================

def create_event_table(con, file_path: Path):
    source = sql_path(file_path)

    con.execute(f"""
        CREATE TEMP TABLE raw_events AS
        SELECT *
        FROM read_csv_auto(
            '{source}',
            header = true,
            all_varchar = true,
            sample_size = -1
        )
    """)

    columns = [
        row[0]
        for row in con.execute(
            "DESCRIBE raw_events"
        ).fetchall()
    ]

    detected = detect_columns(columns)

    required = [
        "case_id",
        "activity",
        "timestamp"
    ]

    missing = [
        name
        for name in required
        if not detected.get(name)
    ]

    if missing:
        raise ValueError(
            "Cannot identify required Event Log columns: "
            + ", ".join(missing)
            + ". Available columns: "
            + ", ".join(columns)
        )

    case_col = sql_identifier(detected["case_id"])
    activity_col = sql_identifier(detected["activity"])
    timestamp_col = sql_identifier(detected["timestamp"])

    con.execute(f"""
        CREATE TEMP TABLE events AS

        WITH normalized AS (
            SELECT
                NULLIF(
                    TRIM(CAST({case_col} AS VARCHAR)),
                    ''
                ) AS case_id,

                NULLIF(
                    TRIM(CAST({activity_col} AS VARCHAR)),
                    ''
                ) AS activity,

                TRY_CAST(
                    REGEXP_REPLACE(
                        TRIM(CAST({timestamp_col} AS VARCHAR)),
                        '\\s+UTC$',
                        ''
                    ) AS TIMESTAMP
                ) AS event_time

            FROM raw_events
        )

        SELECT
            case_id,
            activity,
            event_time

        FROM normalized

        WHERE
            case_id IS NOT NULL
            AND activity IS NOT NULL
            AND event_time IS NOT NULL
    """)

    con.execute("DROP TABLE raw_events")

    return detected


# =========================================================
# DISCOVERY: NODES
# =========================================================

def nodes_query():
    return """
        SELECT
            activity,
            COUNT(*) AS frequency,
            COUNT(DISTINCT case_id) AS case_frequency

        FROM events

        GROUP BY activity

        ORDER BY frequency DESC
    """


# =========================================================
# DISCOVERY: EDGES
# =========================================================

def edges_query():
    return f"""
        WITH ordered AS (
            SELECT
                case_id,
                activity AS source,

                LEAD(activity) OVER (
                    PARTITION BY case_id
                    ORDER BY event_time, activity
                ) AS target,

                event_time AS source_time,

                LEAD(event_time) OVER (
                    PARTITION BY case_id
                    ORDER BY event_time, activity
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

            WHERE
                target IS NOT NULL
                AND source_time IS NOT NULL
                AND target_time IS NOT NULL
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

            COUNT(*) FILTER (
                WHERE gap_seconds <= {MAX_GAP_SECONDS}
            ) AS transitions_within_threshold

        FROM transitions

        GROUP BY source, target

        ORDER BY frequency DESC
    """


# =========================================================
# DISCOVERY: START ACTIVITIES
# =========================================================

def start_activities_query():
    return """
        WITH ranked AS (
            SELECT
                case_id,
                activity,

                ROW_NUMBER() OVER (
                    PARTITION BY case_id
                    ORDER BY event_time, activity
                ) AS position

            FROM events
        )

        SELECT
            activity,
            COUNT(*) AS frequency

        FROM ranked

        WHERE position = 1

        GROUP BY activity

        ORDER BY frequency DESC
    """


# =========================================================
# DISCOVERY: END ACTIVITIES
# =========================================================

def end_activities_query():
    return """
        WITH ranked AS (
            SELECT
                case_id,
                activity,

                ROW_NUMBER() OVER (
                    PARTITION BY case_id
                    ORDER BY event_time DESC, activity DESC
                ) AS position

            FROM events
        )

        SELECT
            activity,
            COUNT(*) AS frequency

        FROM ranked

        WHERE position = 1

        GROUP BY activity

        ORDER BY frequency DESC
    """


# =========================================================
# DISCOVERY: VARIANTS
# =========================================================

def create_variants_tables(con):
    """
    A variant is a unique ordered sequence of activities
    within a case.

    Example:
        Case 1: A -> B -> C
        Case 2: A -> B -> C
        Case 3: A -> C

    Result:
        Variant 1: A -> B -> C (2 cases)
        Variant 2: A -> C     (1 case)
    """

    # One ordered activity sequence per case.
    con.execute("""
        CREATE TEMP TABLE case_variants AS

        SELECT
            case_id,

            LIST(
                activity
                ORDER BY event_time, activity
            ) AS activity_sequence,

            COUNT(*) AS event_count,

            MIN(event_time) AS start_time,

            MAX(event_time) AS end_time,

            DATE_DIFF(
                'second',
                MIN(event_time),
                MAX(event_time)
            ) AS case_duration_seconds

        FROM events

        GROUP BY case_id
    """)

    # Group cases having identical activity sequences.
    con.execute("""
        CREATE TEMP TABLE variants AS

        WITH grouped AS (
            SELECT
                activity_sequence,

                COUNT(*) AS case_frequency,

                AVG(event_count) AS avg_event_count,

                AVG(
                    case_duration_seconds
                ) AS avg_duration_seconds

            FROM case_variants

            GROUP BY activity_sequence
        ),

        ranked AS (
            SELECT
                ROW_NUMBER() OVER (
                    ORDER BY
                        case_frequency DESC,
                        array_to_string(
                            activity_sequence,
                            ' -> '
                        )
                ) AS variant_id,

                activity_sequence,

                case_frequency,

                avg_event_count,

                avg_duration_seconds

            FROM grouped
        ),

        total AS (
            SELECT SUM(case_frequency) AS total_cases
            FROM ranked
        )

        SELECT
            ranked.variant_id,

            array_to_string(
                ranked.activity_sequence,
                ' -> '
            ) AS variant,

            ranked.activity_sequence,

            ranked.case_frequency,

            ROUND(
                ranked.case_frequency * 100.0
                / NULLIF(total.total_cases, 0),
                4
            ) AS percentage,

            ROUND(
                ranked.avg_event_count,
                2
            ) AS avg_event_count,

            ROUND(
                ranked.avg_duration_seconds,
                2
            ) AS avg_duration_seconds

        FROM ranked
        CROSS JOIN total

        ORDER BY
            ranked.case_frequency DESC,
            ranked.variant_id
    """)


def variants_query():
    return """
        SELECT
            variant_id,
            variant,
            case_frequency,
            percentage,
            avg_event_count,
            avg_duration_seconds

        FROM variants

        ORDER BY
            case_frequency DESC,
            variant_id
    """


def case_variants_query():
    return """
        SELECT
            cv.case_id,

            v.variant_id,

            v.variant,

            cv.event_count,

            cv.start_time,

            cv.end_time,

            cv.case_duration_seconds

        FROM case_variants cv

        INNER JOIN variants v
            ON cv.activity_sequence = v.activity_sequence

        ORDER BY cv.case_id
    """


# =========================================================
# STATISTICS: CASE ANALYSIS
# =========================================================

def case_statistics_query():
    return """
        SELECT
            COUNT(*) AS total_cases,

            ROUND(
                AVG(event_count),
                2
            ) AS avg_events_per_case,

            MEDIAN(event_count)
                AS median_events_per_case,

            MIN(event_count)
                AS min_events_per_case,

            MAX(event_count)
                AS max_events_per_case,

            ROUND(
                AVG(case_duration_seconds),
                2
            ) AS avg_case_duration_seconds,

            MEDIAN(case_duration_seconds)
                AS median_case_duration_seconds,

            QUANTILE_CONT(
                case_duration_seconds,
                0.90
            ) AS p90_case_duration_seconds

        FROM case_variants
    """


# =========================================================
# MAIN DISCOVERY SERVICE
# =========================================================

def run_discovery(dataset):

    file_path = Path(dataset.storage_path)

    if not file_path.is_file():
        raise FileNotFoundError(
            "Dataset file not found"
        )

    if dataset.file_format.lower() != "csv":
        raise ValueError(
            "Discovery currently supports CSV datasets only"
        )

    output_dir = (
        STORAGE_DIR
        / "process_mining"
        / str(dataset.id)
        / "discovery"
    )

    temp_dir = output_dir / "duckdb_tmp"

    output_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    temp_dir.mkdir(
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
            f"SET temp_directory = '{sql_path(temp_dir)}'"
        )

        # -------------------------------------------------
        # STEP 1: Load events
        # -------------------------------------------------

        detected = create_event_table(
            con,
            file_path
        )

        # -------------------------------------------------
        # STEP 2: Basic summary
        # -------------------------------------------------

        summary = con.execute("""
            SELECT
                COUNT(*) AS total_events,
                COUNT(DISTINCT case_id) AS total_cases,
                COUNT(DISTINCT activity) AS total_activities

            FROM events
        """).fetchone()

        total_events, total_cases, total_activities = summary

        if total_events == 0:
            raise ValueError(
                "No valid events found in dataset. "
                "Check Case ID, Activity and Timestamp values."
            )

        # -------------------------------------------------
        # STEP 3: Nodes
        # -------------------------------------------------

        nodes_sql = nodes_query()

        export_csv(
            con,
            nodes_sql,
            output_dir / "dfg_nodes.csv"
        )

        nodes = fetch_records(
            con,
            nodes_sql
        )

        # -------------------------------------------------
        # STEP 4: Edges
        # -------------------------------------------------

        edges_sql = edges_query()

        export_csv(
            con,
            edges_sql,
            output_dir / "dfg_edges.csv"
        )

        edges = fetch_records(
            con,
            edges_sql
        )

        total_transitions = sum(
            int(edge["frequency"])
            for edge in edges
        )

        # -------------------------------------------------
        # STEP 5: Start activities
        # -------------------------------------------------

        start_sql = start_activities_query()

        export_csv(
            con,
            start_sql,
            output_dir / "dfg_start_activities.csv"
        )

        start_activities = fetch_records(
            con,
            start_sql
        )

        # -------------------------------------------------
        # STEP 6: End activities
        # -------------------------------------------------

        end_sql = end_activities_query()

        export_csv(
            con,
            end_sql,
            output_dir / "dfg_end_activities.csv"
        )

        end_activities = fetch_records(
            con,
            end_sql
        )

        # -------------------------------------------------
        # STEP 7: Variants
        # -------------------------------------------------

        create_variants_tables(con)

        variants_sql = variants_query()

        export_csv(
            con,
            variants_sql,
            output_dir / "variants.csv"
        )

        variants = fetch_records(
            con,
            variants_sql
        )

        case_variants_sql = case_variants_query()

        export_csv(
            con,
            case_variants_sql,
            output_dir / "case_variants.csv"
        )

        total_variants = con.execute("""
            SELECT COUNT(*)
            FROM variants
        """).fetchone()[0]

        # -------------------------------------------------
        # STEP 8: Case statistics
        # -------------------------------------------------

        case_stats = fetch_records(
            con,
            case_statistics_query()
        )[0]

        # -------------------------------------------------
        # STEP 9: Summary
        # -------------------------------------------------

        result_summary = {
            "total_events": int(total_events),
            "total_cases": int(total_cases),
            "total_activities": int(total_activities),
            "total_variants": int(total_variants),
            "total_transitions": int(total_transitions),
            "max_gap_seconds": MAX_GAP_SECONDS
        }

        export_csv(
            con,
            f"""
            SELECT
                {int(total_events)} AS total_events,
                {int(total_cases)} AS total_cases,
                {int(total_activities)} AS total_activities,
                {int(total_variants)} AS total_variants,
                {int(total_transitions)} AS total_transitions,
                {MAX_GAP_SECONDS} AS max_gap_seconds
            """,
            output_dir / "dfg_summary.csv"
        )

        # -------------------------------------------------
        # STEP 10: Export case statistics
        # -------------------------------------------------

        export_csv(
            con,
            case_statistics_query(),
            output_dir / "case_statistics.csv"
        )

        # -------------------------------------------------
        # STEP 11: Return complete discovery result
        # -------------------------------------------------

        return {
            "dataset_id": dataset.id,

            "algorithm": "DFG",

            "summary": result_summary,

            "case_statistics": case_stats,

            "detected_columns": detected,

            "nodes": nodes,

            "edges": edges,

            "variants": variants,

            "start_activities": start_activities,

            "end_activities": end_activities,

            "output_directory": str(output_dir)
        }

    finally:
        con.close()
