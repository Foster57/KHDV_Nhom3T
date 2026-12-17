
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class DatasetSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int 
    name: str
    original_filename: str
    file_format: str
    file_size_bytes: int
    record_count: int | None
    case_count: int | None
    event_count: int | None
    status: str
    created_at: datetime


class DatasetDetail(DatasetSummary):
    columns: list[str] | None = None


class DatasetRename(BaseModel):
    name: str = Field(min_length=1, max_length=255)


class DatasetPreview(BaseModel):
    dataset_id: int
    columns: list[str]
    rows: list[dict[str, Any]]
    total_rows: int
    page: int
    page_size: int


class DatasetQuality(BaseModel):
    dataset_id: int
    is_valid: bool
    total_rows: int
    duplicate_rows: int
    missing_values: dict[str, int]
    detected_columns: dict[str, str | None]
    warnings: list[str]
