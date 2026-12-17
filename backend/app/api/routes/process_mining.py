
import logging
from pathlib import Path

import duckdb

from app.services.process_mining.journey import (
    run_journey,
    get_journey_directory,
)

from app.services.process_mining.analytics import (
    run_analytics,
    get_analytics_directory,
)

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query
)

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db

from app.models.dataset import Dataset
from app.models.user import User

from app.services.process_mining.discovery import (
    run_discovery,
    STORAGE_DIR,
    sql_path
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/process-mining",
    tags=["Process Mining"]
)


# =========================================================
# CONFIGURATION
# =========================================================

DISCOVERY_FILES = [
    "dfg_nodes.csv",
    "dfg_edges.csv",
    "dfg_start_activities.csv",
    "dfg_end_activities.csv",
    "dfg_summary.csv",
    "variants.csv",
    "case_variants.csv",
    "case_statistics.csv"
]

CORE_DISCOVERY_FILES = [
    "dfg_nodes.csv",
    "dfg_edges.csv",
    "dfg_start_activities.csv",
    "dfg_end_activities.csv",
    "dfg_summary.csv",
    "variants.csv",
    "case_statistics.csv"
]

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100


# =========================================================
# DATASET ACCESS
# =========================================================


def get_owned_dataset(
    dataset_id: int,
    current_user: User,
    db: Session
) -> Dataset:

    query = select(Dataset).where(
        Dataset.id == dataset_id
    )

    if current_user.role != "admin":
        query = query.where(
            Dataset.owner_id == current_user.id
        )

    dataset = db.scalar(query)

    if not dataset:
        raise HTTPException(
            status_code=404,
            detail="Dataset not found"
        )

    return dataset


# =========================================================
# STORAGE UTILITIES
# =========================================================

def get_discovery_directory(dataset_id: int) -> Path:

    return (
        STORAGE_DIR
        / "process_mining"
        / str(dataset_id)
        / "discovery"
    )


def validate_discovery_files(output_dir: Path):

    missing = [
        filename
        for filename in CORE_DISCOVERY_FILES
        if not (output_dir / filename).is_file()
    ]

    if missing:
        raise HTTPException(
            status_code=404,
            detail={
                "message": "Discovery results are incomplete",
                "missing_files": missing
            }
        )


def read_csv_records(
    file_path: Path,
    limit: int = 100
) -> list[dict]:

    if not file_path.is_file():
        return []

    con = duckdb.connect()

    try:
        query = f"""
            SELECT *
            FROM read_csv_auto(
                '{sql_path(file_path)}',
                header = true
            )
            LIMIT {int(limit)}
        """

        cursor = con.execute(query)

        columns = [
            item[0]
            for item in cursor.description
        ]

        return [
            dict(zip(columns, row))
            for row in cursor.fetchall()
        ]

    finally:
        con.close()


# =========================================================
# DISCOVERY EXECUTION
# =========================================================

@router.post("/{dataset_id}/discovery")
def discover_process(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db
    )

    if not dataset.file_format or (
        dataset.file_format.lower() != "csv"
    ):
        raise HTTPException(
            status_code=400,
            detail="Process Discovery currently supports CSV only"
        )

    try:
        result = run_discovery(dataset)

        # Avoid sending potentially hundreds of thousands
        # of variants in one API response.
        variants = result.pop("variants", [])

        variants_preview = variants[:20]

        return {
            "success": True,

            "message": "Process Discovery completed successfully",

            **result,

            "variants_preview": variants_preview,

            "variants_pagination": {
                "total": len(variants),
                "page": 1,
                "page_size": 20,
                "has_more": len(variants) > 20
            }
        }

    except FileNotFoundError as error:

        raise HTTPException(
            status_code=404,
            detail=str(error)
        )

    except ValueError as error:

        raise HTTPException(
            status_code=422,
            detail=str(error)
        )

    except Exception:

        logger.exception(
            "Process Discovery failed for dataset %s",
            dataset_id
        )

        raise HTTPException(
            status_code=500,
            detail="Process Discovery failed. Check backend logs."
        )


# =========================================================
# DISCOVERY STATUS
# =========================================================

@router.get("/{dataset_id}/discovery")
def get_discovery_result(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db
    )

    output_dir = get_discovery_directory(
        dataset.id
    )

    available_outputs = [
        filename
        for filename in DISCOVERY_FILES
        if (output_dir / filename).is_file()
    ]

    missing_files = [
        filename
        for filename in CORE_DISCOVERY_FILES
        if filename not in available_outputs
    ]

    completed = len(missing_files) == 0

    summary = {}

    case_statistics = {}

    if completed:

        try:
            summary_records = read_csv_records(
                output_dir / "dfg_summary.csv",
                limit=1
            )

            if summary_records:
                summary = summary_records[0]

            case_records = read_csv_records(
                output_dir / "case_statistics.csv",
                limit=1
            )

            if case_records:
                case_statistics = case_records[0]

        except Exception:

            logger.exception(
                "Failed to read Discovery summary for dataset %s",
                dataset_id
            )

            raise HTTPException(
                status_code=500,
                detail="Could not read Discovery results"
            )

    return {
        "dataset_id": dataset.id,

        "discovery_completed": completed,

        "available_outputs": available_outputs,

        "missing_files": missing_files,

        "summary": summary,

        "case_statistics": case_statistics
    }


# =========================================================
# VARIANTS API
# =========================================================

@router.get("/{dataset_id}/discovery/variants")
def get_discovery_variants(
    dataset_id: int,

    page: int = Query(
        default=1,
        ge=1
    ),

    page_size: int = Query(
        default=DEFAULT_PAGE_SIZE,
        ge=1,
        le=MAX_PAGE_SIZE
    ),

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)
):

    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db
    )

    output_dir = get_discovery_directory(
        dataset.id
    )

    variants_file = output_dir / "variants.csv"

    if not variants_file.is_file():
        raise HTTPException(
            status_code=404,
            detail="Variants have not been discovered yet"
        )

    offset = (page - 1) * page_size

    con = duckdb.connect()

    try:

        source = sql_path(variants_file)

        total = con.execute(f"""
            SELECT COUNT(*)
            FROM read_csv_auto(
                '{source}',
                header = true
            )
        """).fetchone()[0]

        records = con.execute(f"""
            SELECT *
            FROM read_csv_auto(
                '{source}',
                header = true
            )
            ORDER BY
                case_frequency DESC,
                variant_id
            LIMIT {int(page_size)}
            OFFSET {int(offset)}
        """)

        columns = [
            item[0]
            for item in records.description
        ]

        variants = [
            dict(zip(columns, row))
            for row in records.fetchall()
        ]

        total_pages = (
            (total + page_size - 1) // page_size
        )

        return {
            "dataset_id": dataset.id,

            "total_variants": total,

            "page": page,

            "page_size": page_size,

            "total_pages": total_pages,

            "has_next": page < total_pages,

            "has_previous": page > 1,

            "variants": variants
        }

    except Exception:

        logger.exception(
            "Failed to retrieve variants for dataset %s",
            dataset_id
        )

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve variants"
        )

    finally:
        con.close()


# =========================================================
# CASE STATISTICS API
# =========================================================

@router.get("/{dataset_id}/discovery/statistics")
def get_discovery_statistics(
    dataset_id: int,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)
):

    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db
    )

    output_dir = get_discovery_directory(
        dataset.id
    )

    validate_discovery_files(output_dir)

    try:

        summary = read_csv_records(
            output_dir / "dfg_summary.csv",
            limit=1
        )

        statistics = read_csv_records(
            output_dir / "case_statistics.csv",
            limit=1
        )

        return {
            "dataset_id": dataset.id,

            "summary": summary[0] if summary else {},

            "case_statistics": (
                statistics[0] if statistics else {}
            )
        }

    except Exception:

        logger.exception(
            "Failed to retrieve statistics for dataset %s",
            dataset_id
        )

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve Discovery statistics"
        )

# =========================================================
# CUSTOMER JOURNEY API
# =========================================================

@router.post("/{dataset_id}/journey")
def execute_customer_journey(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_owned_dataset(dataset_id, current_user, db)

    if not dataset.file_format or dataset.file_format.lower() != "csv":
        raise HTTPException(
            status_code=400,
            detail="Customer Journey currently supports CSV only"
        )

    try:
        return run_journey(dataset)

    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error))

    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))

    except Exception:
        logger.exception(
            "Customer Journey failed for dataset %s",
            dataset_id
        )
        raise HTTPException(
            status_code=500,
            detail="Customer Journey failed. Check backend logs."
        )


@router.get("/{dataset_id}/journey")
def get_customer_journey(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_owned_dataset(dataset_id, current_user, db)
    output_dir = get_journey_directory(dataset.id)

    required_files = [
        "journey_summary.csv",
        "journey_funnel.csv",
        "journey_patterns.csv",
        "journey_transitions.csv",
    ]

    missing = [
        name for name in required_files
        if not (output_dir / name).is_file()
    ]

    if missing:
        raise HTTPException(
            status_code=404,
            detail={
                "message": "Customer Journey has not been executed",
                "missing_files": missing,
            }
        )

    return {
        "dataset_id": dataset.id,
        "success": True,
        "summary": (
            read_csv_records(
                output_dir / "journey_summary.csv", 1
            ) or [{}]
        )[0],
        "funnel": (
            read_csv_records(
                output_dir / "journey_funnel.csv", 1
            ) or [{}]
        )[0],
        "journey_patterns": read_csv_records(
            output_dir / "journey_patterns.csv", 20
        ),
        "transitions": read_csv_records(
            output_dir / "journey_transitions.csv", 20
        ),
    }


# =========================================================
# ANALYTICS API
# =========================================================

@router.post("/{dataset_id}/analytics")
def execute_process_analytics(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_owned_dataset(dataset_id, current_user, db)

    if not dataset.file_format or dataset.file_format.lower() != "csv":
        raise HTTPException(
            status_code=400,
            detail="Analytics currently supports CSV only"
        )

    try:
        return run_analytics(dataset)

    except FileNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error))

    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))

    except Exception:
        logger.exception(
            "Analytics failed for dataset %s",
            dataset_id
        )
        raise HTTPException(
            status_code=500,
            detail="Analytics failed. Check backend logs."
        )


@router.get("/{dataset_id}/analytics")
def get_process_analytics(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    dataset = get_owned_dataset(dataset_id, current_user, db)
    output_dir = get_analytics_directory(dataset.id)

    required_files = [
        "analytics_summary.csv",
        "activity_metrics.csv",
        "funnel_metrics.csv",
        "transition_metrics.csv",
    ]

    missing = [
        name for name in required_files
        if not (output_dir / name).is_file()
    ]

    if missing:
        raise HTTPException(
            status_code=404,
            detail={
                "message": "Analytics has not been executed",
                "missing_files": missing,
            }
        )

    return {
        "dataset_id": dataset.id,
        "success": True,
        "summary": (
            read_csv_records(
                output_dir / "analytics_summary.csv", 1
            ) or [{}]
        )[0],
        "funnel": (
            read_csv_records(
                output_dir / "funnel_metrics.csv", 1
            ) or [{}]
        )[0],
        "activities": read_csv_records(
            output_dir / "activity_metrics.csv", 100
        ),
        "transitions": read_csv_records(
            output_dir / "transition_metrics.csv", 100
        ),
    }
