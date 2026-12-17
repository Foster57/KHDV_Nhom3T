
from pathlib import Path

import duckdb

from app.services.process_mining.discovery import (
    STORAGE_DIR,
    MEMORY_LIMIT,
    THREADS,
    sql_path,
    export_csv,
    fetch_records,
    create_event_table,
)


def get_journey_directory(dataset_id: int) -> Path:
    return (
        STORAGE_DIR
        / "process_mining"
        / str(dataset_id)
        / "journey"
    )


def run_journey(dataset):
    file_path = Path(dataset.storage_path)

    if not file_path.is_file():
        raise FileNotFoundError("Dataset file not found")

    if dataset.file_format.lower() != "csv":
        raise ValueError("Customer Journey currently supports CSV only")

    output_dir = get_journey_directory(dataset.id)
    temp_dir = output_dir / "duckdb_tmp"

    output_dir.mkdir(parents=True, exist_ok=True)
    temp_dir.mkdir(parents=True, exist_ok=True)

    con = duckdb.connect()

    try:
        con.execute(f"SET memory_limit = '{MEMORY_LIMIT}'")
        con.execute(f"SET threads = {THREADS}")
        con.execute(
            f"SET temp_directory = '{sql_path(temp_dir)}'"
        )

        # 1. Load and normalize the original event log.
        create_event_table(con, file_path)

        total_events = con.execute(
            "SELECT COUNT(*) FROM events"
        ).fetchone()[0]

        if total_events == 0:
            raise ValueError("No valid events found in dataset")

        # 2. Build one ordered journey for each case.
        con.execute("""
            CREATE TEMP TABLE case_journeys AS
            SELECT
                case_id,
                LIST(
                    activity
                    ORDER BY event_time, activity
                ) AS activity_sequence,
                COUNT(*) AS event_count,
                MIN(event_time) AS start_time,
                MAX(event_time) AS end_time
            FROM events
            GROUP BY case_id
        """)

        # 3. Group identical journeys.
        con.execute("""
            CREATE TEMP TABLE journey_patterns AS
            WITH grouped AS (
                SELECT
                    activity_sequence,
                    COUNT(*) AS case_frequency,
                    AVG(event_count) AS avg_event_count
                FROM case_journeys
                GROUP BY activity_sequence
            ),
            total AS (
                SELECT SUM(case_frequency) AS total_cases
                FROM grouped
            )
            SELECT
                ROW_NUMBER() OVER (
                    ORDER BY
                        case_frequency DESC,
                        array_to_string(activity_sequence, ' -> ')
                ) AS journey_id,
                array_to_string(
                    activity_sequence,
                    ' -> '
                ) AS journey,
                case_frequency,
                ROUND(
                    case_frequency * 100.0
                    / NULLIF(total.total_cases, 0),
                    4
                ) AS percentage,
                ROUND(avg_event_count, 2) AS avg_event_count
            FROM grouped
            CROSS JOIN total
        """)

        # 4. Analyze transitions inside customer journeys.
        con.execute("""
            CREATE TEMP TABLE journey_transitions AS
            WITH ordered AS (
                SELECT
                    case_id,
                    activity AS source,
                    LEAD(activity) OVER (
                        PARTITION BY case_id
                        ORDER BY event_time, activity
                    ) AS target
                FROM events
            )
            SELECT
                source,
                target,
                COUNT(*) AS frequency,
                COUNT(DISTINCT case_id) AS case_frequency
            FROM ordered
            WHERE target IS NOT NULL
            GROUP BY source, target
            ORDER BY frequency DESC
        """)

        # 5. Build an ordered conversion funnel per case.
        con.execute("""
            CREATE TEMP TABLE case_funnel AS
            WITH first_view AS (
                SELECT
                    case_id,
                    MIN(event_time) AS view_time
                FROM events
                WHERE LOWER(activity) = 'view'
                GROUP BY case_id
            ),
            first_cart AS (
                SELECT
                    e.case_id,
                    MIN(e.event_time) AS cart_time
                FROM events e
                INNER JOIN first_view v
                    ON e.case_id = v.case_id
                WHERE
                    LOWER(e.activity) = 'cart'
                    AND e.event_time >= v.view_time
                GROUP BY e.case_id
            ),
            first_purchase AS (
                SELECT
                    e.case_id,
                    MIN(e.event_time) AS purchase_time
                FROM events e
                INNER JOIN first_cart c
                    ON e.case_id = c.case_id
                WHERE
                    LOWER(e.activity) = 'purchase'
                    AND e.event_time >= c.cart_time
                GROUP BY e.case_id
            )
            SELECT
                v.case_id,
                v.view_time,
                c.cart_time,
                p.purchase_time
            FROM first_view v
            LEFT JOIN first_cart c
                ON v.case_id = c.case_id
            LEFT JOIN first_purchase p
                ON v.case_id = p.case_id
        """)

        funnel_query = """
            SELECT
                COUNT(*) AS cases_with_view,

                COUNT(cart_time) AS cases_with_cart_after_view,

                COUNT(purchase_time) AS cases_with_purchase_after_cart,

                ROUND(
                    COUNT(cart_time) * 100.0
                    / NULLIF(COUNT(*), 0),
                    2
                ) AS view_to_cart_rate,

                ROUND(
                    COUNT(purchase_time) * 100.0
                    / NULLIF(COUNT(cart_time), 0),
                    2
                ) AS cart_to_purchase_rate,

                ROUND(
                    (
                        COUNT(cart_time) - COUNT(purchase_time)
                    ) * 100.0
                    / NULLIF(COUNT(cart_time), 0),
                    2
                ) AS cart_abandonment_rate

            FROM case_funnel
        """

        export_csv(
            con,
            funnel_query,
            output_dir / "journey_funnel.csv"
        )

        export_csv(
            con,
            """
            SELECT *
            FROM journey_patterns
            ORDER BY case_frequency DESC, journey_id
            """,
            output_dir / "journey_patterns.csv"
        )

        export_csv(
            con,
            """
            SELECT *
            FROM journey_transitions
            ORDER BY frequency DESC
            """,
            output_dir / "journey_transitions.csv"
        )

        summary = {
            "total_cases": con.execute(
                "SELECT COUNT(*) FROM case_journeys"
            ).fetchone()[0],
            "total_events": total_events,
            "total_journey_patterns": con.execute(
                "SELECT COUNT(*) FROM journey_patterns"
            ).fetchone()[0],
            "total_transitions": con.execute(
                "SELECT COUNT(*) FROM journey_transitions"
            ).fetchone()[0],
        }

        export_csv(
            con,
            f"""
            SELECT
                {int(summary["total_cases"])} AS total_cases,
                {int(summary["total_events"])} AS total_events,
                {int(summary["total_journey_patterns"])}
                    AS total_journey_patterns,
                {int(summary["total_transitions"])}
                    AS total_transitions
            """,
            output_dir / "journey_summary.csv"
        )

        funnel = fetch_records(con, funnel_query)

        patterns = fetch_records(con, """
            SELECT *
            FROM journey_patterns
            ORDER BY case_frequency DESC, journey_id
            LIMIT 20
        """)

        transitions = fetch_records(con, """
            SELECT *
            FROM journey_transitions
            ORDER BY frequency DESC
            LIMIT 20
        """)

        return {
            "dataset_id": dataset.id,
            "success": True,
            "summary": summary,
            "funnel": funnel[0] if funnel else {},
            "journey_patterns": patterns,
            "transitions": transitions,
            "output_directory": str(output_dir),
        }

    finally:
        con.close()
