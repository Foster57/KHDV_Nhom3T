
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


def get_analytics_directory(dataset_id: int) -> Path:
    return (
        STORAGE_DIR
        / "process_mining"
        / str(dataset_id)
        / "analytics"
    )


def run_analytics(dataset):
    file_path = Path(dataset.storage_path)

    if not file_path.is_file():
        raise FileNotFoundError("Dataset file not found")

    if dataset.file_format.lower() != "csv":
        raise ValueError("Analytics currently supports CSV only")

    output_dir = get_analytics_directory(dataset.id)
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

        # 1. Load original event log independently.
        create_event_table(con, file_path)

        total_events = con.execute(
            "SELECT COUNT(*) FROM events"
        ).fetchone()[0]

        if total_events == 0:
            raise ValueError("No valid events found in dataset")

        # 2. General event-log KPIs.
        con.execute("""
            CREATE TEMP TABLE case_metrics AS
            SELECT
                case_id,
                COUNT(*) AS event_count,
                MIN(event_time) AS start_time,
                MAX(event_time) AS end_time,
                DATE_DIFF(
                    'second',
                    MIN(event_time),
                    MAX(event_time)
                ) AS duration_seconds
            FROM events
            GROUP BY case_id
        """)

        summary_query = """
            SELECT
                COUNT(*) AS total_cases,

                (SELECT COUNT(*) FROM events)
                    AS total_events,

                (
                    SELECT COUNT(DISTINCT activity)
                    FROM events
                ) AS total_activities,

                ROUND(AVG(event_count), 2)
                    AS avg_events_per_case,

                ROUND(AVG(duration_seconds), 2)
                    AS avg_case_duration_seconds,

                MEDIAN(duration_seconds)
                    AS median_case_duration_seconds,

                QUANTILE_CONT(duration_seconds, 0.90)
                    AS p90_case_duration_seconds

            FROM case_metrics
        """

        # 3. Activity-level metrics.
        activity_query = """
            SELECT
                activity,
                COUNT(*) AS event_frequency,
                COUNT(DISTINCT case_id) AS case_frequency,

                ROUND(
                    COUNT(*) * 100.0
                    / SUM(COUNT(*)) OVER (),
                    2
                ) AS event_percentage

            FROM events
            GROUP BY activity
            ORDER BY event_frequency DESC
        """

        # 4. Ordered conversion funnel.
        funnel_query = """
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
            ),
            funnel AS (
                SELECT
                    v.case_id,
                    c.cart_time,
                    p.purchase_time
                FROM first_view v
                LEFT JOIN first_cart c
                    ON v.case_id = c.case_id
                LEFT JOIN first_purchase p
                    ON v.case_id = p.case_id
            )
            SELECT
                COUNT(*) AS cases_with_view,

                COUNT(cart_time) AS cases_with_cart,

                COUNT(purchase_time) AS cases_with_purchase,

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
                    COUNT(purchase_time) * 100.0
                    / NULLIF(COUNT(*), 0),
                    2
                ) AS view_to_purchase_rate,

                ROUND(
                    (
                        COUNT(cart_time) - COUNT(purchase_time)
                    ) * 100.0
                    / NULLIF(COUNT(cart_time), 0),
                    2
                ) AS cart_abandonment_rate

            FROM funnel
        """

        # 5. Transition metrics.
        transition_query = """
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
                COUNT(*) AS transition_frequency,
                COUNT(DISTINCT case_id) AS case_frequency
            FROM ordered
            WHERE target IS NOT NULL
            GROUP BY source, target
            ORDER BY transition_frequency DESC
        """

        # 6. Export independent Analytics results.
        export_csv(
            con,
            summary_query,
            output_dir / "analytics_summary.csv"
        )

        export_csv(
            con,
            activity_query,
            output_dir / "activity_metrics.csv"
        )

        export_csv(
            con,
            funnel_query,
            output_dir / "funnel_metrics.csv"
        )

        export_csv(
            con,
            transition_query,
            output_dir / "transition_metrics.csv"
        )

        summary = fetch_records(con, summary_query)
        activities = fetch_records(con, activity_query)
        funnel = fetch_records(con, funnel_query)
        transitions = fetch_records(con, """
            SELECT *
            FROM (
                """ + transition_query + """
            ) AS t
            LIMIT 20
        """)

        return {
            "dataset_id": dataset.id,
            "success": True,
            "summary": summary[0] if summary else {},
            "funnel": funnel[0] if funnel else {},
            "activities": activities,
            "transitions": transitions,
            "output_directory": str(output_dir),
        }

    finally:
        con.close()
