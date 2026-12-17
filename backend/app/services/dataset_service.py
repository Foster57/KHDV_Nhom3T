
from pathlib import Path
import json
import re
import sqlite3
import tempfile
from contextlib import closing

import pandas as pd


# ==========================================
# CONFIGURATION
# ==========================================

# Storage nằm trong backend/storage
STORAGE_DIR = Path(__file__).resolve().parents[2] / "storage"

# Giới hạn upload: 700 MB
MAX_FILE_SIZE = 700 * 1024 * 1024

# Số dòng đọc mỗi lần khi quét CSV
CSV_CHUNK_SIZE = 100_000


# ==========================================
# COLUMN DETECTION
# ==========================================

COLUMN_ALIASES = {
    "case_id": [
        "case_id",
        "caseid",
        "case",
        "caseconceptname",
        "caseidentifier",
        "case_instance_id",
        "process_instance_id",
        "user_session",
        "usersession",
        "session_id",
        "sessionid",
        "customer_session",
        "customersession",
    ],

    "activity": [
        "activity",
        "activity_name",
        "activityname",
        "conceptname",
        "event",
        "event_name",
        "eventname",
        "event_type",
        "eventtype",
        "action",
    ],

    "timestamp": [
        "timestamp",
        "time",
        "time:timestamp",
        "event_time",
        "eventtime",
        "event_timestamp",
        "eventtimestamp",
        "datetime",
        "date_time",
        "created_at",
        "createdat",
    ],
}


def normalize_column(name: str) -> str:
    """
    Normalize column names:
    'User Session' -> 'usersession'
    'event_time' -> 'eventtime'
    'time:timestamp' -> 'timestamp'
    """

    return re.sub(
        r"[^a-z0-9]",
        "",
        str(name).strip().lower()
    )


def detect_columns(columns: list[str]) -> dict:
    """
    Detect canonical Process Mining columns.

    Returns:
        {
            "case_id": original column name or None,
            "activity": original column name or None,
            "timestamp": original column name or None
        }
    """

    normalized = {
        normalize_column(column): column
        for column in columns
    }

    detected = {}

    for target, aliases in COLUMN_ALIASES.items():
        detected[target] = None

        for alias in aliases:
            key = normalize_column(alias)

            if key in normalized:
                detected[target] = normalized[key]
                break

    return detected


# ==========================================
# DATA LOADING
# ==========================================

def load_dataframe(file_path: str, file_format: str):
    """
    Load DataFrame for preview, quality analysis
    and operations that require the complete dataset.
    """

    path = Path(file_path)

    if not path.is_file():
        raise FileNotFoundError("Dataset file not found")

    if file_format.lower() == "csv":
        return pd.read_csv(
            path,
            low_memory=False,
            encoding="utf-8-sig",
            encoding_errors="replace"
        )

    if file_format.lower() == "xes":
        import pm4py

        event_log = pm4py.read_xes(str(path))
        return pm4py.convert_to_dataframe(event_log)

    raise ValueError("Unsupported file format")


# ==========================================
# CSV INSPECTION
# ==========================================

def inspect_csv(file_path: str) -> dict:
    """
    Inspect a large CSV file using chunks.

    - Does not load the entire CSV into RAM.
    - Uses temporary SQLite storage to count unique case IDs.
    - Explicitly closes SQLite and CSV resources.
    - Avoids Windows PermissionError when deleting temp files.
    """

    path = Path(file_path)

    if not path.is_file():
        raise FileNotFoundError("Dataset file not found")

    # --------------------------------------
    # 1. Read CSV header
    # --------------------------------------

    header = pd.read_csv(
        path,
        nrows=0,
        encoding="utf-8-sig",
        encoding_errors="replace"
    )

    columns = [
        str(column)
        for column in header.columns
    ]

    detected = detect_columns(columns)
    case_column = detected["case_id"]

    record_count = 0
    case_count = None

    # --------------------------------------
    # 2. Count records and unique cases
    # --------------------------------------

    if case_column:

        # SQLite database is temporary.
        # The connection MUST close before
        # TemporaryDirectory removes its files.
        with tempfile.TemporaryDirectory() as temp_dir:

            db_path = Path(temp_dir) / "case_ids.sqlite"

            # closing() explicitly calls connection.close().
            # sqlite3.Connection's own context manager
            # does not automatically close the connection.
            with closing(sqlite3.connect(db_path)) as connection:

                connection.execute("""
                    CREATE TABLE case_ids (
                        value TEXT PRIMARY KEY
                    ) WITHOUT ROWID
                """)

                # Read CSV in chunks to control RAM usage.
                with pd.read_csv(
                    path,
                    chunksize=CSV_CHUNK_SIZE,
                    low_memory=False,
                    encoding="utf-8-sig",
                    encoding_errors="replace"
                ) as reader:

                    for chunk in reader:

                        record_count += len(chunk)

                        values = chunk[case_column].dropna()

                        connection.executemany(
                            """
                            INSERT OR IGNORE INTO case_ids(value)
                            VALUES (?)
                            """,
                            (
                                (str(value),)
                                for value in values
                            )
                        )

                # Count unique case IDs.
                result = connection.execute(
                    "SELECT COUNT(*) FROM case_ids"
                ).fetchone()

                case_count = result[0]

                # Commit before closing.
                connection.commit()

            # At this point, SQLite connection is closed.
            # Only now can TemporaryDirectory safely
            # delete case_ids.sqlite on Windows.

    else:

        # If case_id cannot be detected,
        # count records without creating SQLite.
        with pd.read_csv(
            path,
            chunksize=CSV_CHUNK_SIZE,
            low_memory=False,
            encoding="utf-8-sig",
            encoding_errors="replace"
        ) as reader:

            for chunk in reader:
                record_count += len(chunk)

    return {
        "record_count": int(record_count),
        "event_count": int(record_count),
        "case_count": (
            int(case_count)
            if case_count is not None
            else None
        ),
        "columns": columns
    }


# ==========================================
# DATAFRAME INSPECTION
# ==========================================

def inspect_dataframe(df: pd.DataFrame) -> dict:
    """
    Inspect an already-loaded DataFrame.
    Mainly used for XES files and smaller datasets.
    """

    columns = [
        str(column)
        for column in df.columns
    ]

    detected = detect_columns(columns)

    case_column = detected["case_id"]

    case_count = (
        int(df[case_column].nunique())
        if case_column and case_column in df.columns
        else None
    )

    return {
        "record_count": int(len(df)),
        "event_count": int(len(df)),
        "case_count": case_count,
        "columns": columns
    }


def inspect_file(file_path: str, file_format: str) -> dict:
    """
    Inspect dataset without unnecessarily loading
    a large CSV into memory.
    """

    if file_format.lower() == "csv":
        return inspect_csv(file_path)

    df = load_dataframe(
        file_path,
        file_format
    )

    return inspect_dataframe(df)


# ==========================================
# DATA PREVIEW
# ==========================================

def get_preview(
    df: pd.DataFrame,
    page: int = 1,
    page_size: int = 20
) -> dict:

    page = max(1, page)
    page_size = max(1, page_size)

    start = (page - 1) * page_size

    preview = df.iloc[
        start:start + page_size
    ]

    rows = json.loads(
        preview.to_json(
            orient="records",
            date_format="iso"
        )
    )

    return {
        "columns": [
            str(column)
            for column in df.columns
        ],
        "rows": rows,
        "total_rows": int(len(df))
    }


# ==========================================
# DATA QUALITY
# ==========================================

def analyze_quality(df: pd.DataFrame) -> dict:
    """
    Analyze dataset quality.

    Checks:
    - Required Process Mining columns
    - Duplicate rows
    - Missing values
    """

    columns = [
        str(column)
        for column in df.columns
    ]

    detected = detect_columns(columns)

    duplicate_rows = int(
        df.duplicated().sum()
    )

    missing_values = {
        str(column): int(count)
        for column, count in df.isnull().sum().items()
        if count > 0
    }

    warnings = []

    for required in [
        "case_id",
        "activity",
        "timestamp"
    ]:

        if detected[required] is None:
            warnings.append(
                f"Cannot identify the {required} column"
            )

    if duplicate_rows:
        warnings.append(
            f"Found {duplicate_rows} duplicated rows"
        )

    if missing_values:
        warnings.append(
            "Dataset contains missing values"
        )

    is_valid = all(
        detected[key] is not None
        for key in [
            "case_id",
            "activity",
            "timestamp"
        ]
    )

    return {
        "is_valid": is_valid,
        "total_rows": int(len(df)),
        "duplicate_rows": duplicate_rows,
        "missing_values": missing_values,
        "detected_columns": detected,
        "warnings": warnings
    }
