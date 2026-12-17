
import logging
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.dataset import Dataset
from app.models.user import User

from app.schemas.dataset import (
    DatasetSummary,
    DatasetDetail,
    DatasetRename,
    DatasetPreview,
    DatasetQuality,
)

from app.services.dataset_service import (
    STORAGE_DIR,
    MAX_FILE_SIZE,
    load_dataframe,
    inspect_file,
    get_preview,
    analyze_quality,
)


logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/datasets",
    tags=["Datasets"],
)


def get_owned_dataset(
    dataset_id: int,
    current_user: User,
    db: Session,
) -> Dataset:
    query = select(Dataset).where(
        Dataset.id == dataset_id
    )

    # Admin có thể truy cập tất cả dataset.
    # User thông thường chỉ truy cập dataset của mình.
    if current_user.role != "admin":
        query = query.where(
            Dataset.owner_id == current_user.id
        )

    dataset = db.scalar(query)

    if dataset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found",
        )

    return dataset


@router.post(
    "/upload",
    response_model=DatasetDetail,
    status_code=status.HTTP_201_CREATED,
)
async def upload_dataset(
    file: UploadFile = File(...),
    name: str | None = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    original_filename = Path(
        file.filename or ""
    ).name

    extension = Path(
        original_filename
    ).suffix.lower()

    # Validate extension.
    if extension not in {".csv", ".xes"}:
        await file.close()

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only CSV and XES files are supported",
        )

    file_format = extension[1:]

    dataset_name = (
        name.strip()
        if name and name.strip()
        else Path(original_filename).stem
    )

    if not dataset_name:
        await file.close()

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dataset name cannot be empty",
        )

    STORAGE_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    stored_filename = (
        f"{uuid4().hex}{extension}"
    )

    storage_path = STORAGE_DIR / stored_filename

    file_size = 0
    file_saved = False

    try:
        # --------------------------------------------------
        # 1. Save uploaded file in chunks.
        # --------------------------------------------------
        with storage_path.open("wb") as destination:
            while True:
                chunk = await file.read(
                    1024 * 1024
                )

                if not chunk:
                    break

                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=(
                            f"File exceeds the maximum allowed size "
                            f"of {MAX_FILE_SIZE // (1024 * 1024)} MB"
                        ),
                    )

                destination.write(chunk)

        file_saved = True

        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty",
            )

        logger.info(
            "File saved: filename=%s, size=%s, format=%s",
            original_filename,
            file_size,
            file_format,
        )

        # --------------------------------------------------
        # 2. Inspect uploaded file.
        # --------------------------------------------------
        metadata = inspect_file(
            str(storage_path),
            file_format,
        )

        logger.info(
            "Dataset inspection completed: filename=%s, "
            "records=%s, events=%s, cases=%s",
            original_filename,
            metadata.get("record_count"),
            metadata.get("event_count"),
            metadata.get("case_count"),
        )

        # --------------------------------------------------
        # 3. Create database record.
        # --------------------------------------------------
        dataset = Dataset(
            owner_id=current_user.id,
            name=dataset_name,
            original_filename=original_filename,
            file_format=file_format,
            storage_path=str(storage_path),
            file_size_bytes=file_size,
            record_count=metadata["record_count"],
            case_count=metadata["case_count"],
            event_count=metadata["event_count"],
            columns=metadata["columns"],
            status="uploaded",
        )

        db.add(dataset)
        db.commit()
        db.refresh(dataset)

        logger.info(
            "Dataset uploaded successfully: id=%s, owner=%s",
            dataset.id,
            current_user.id,
        )

        return dataset

    except HTTPException:
        db.rollback()

        if file_saved:
            storage_path.unlink(missing_ok=True)

        raise

    except Exception as exc:
        db.rollback()

        logger.exception(
            "Dataset upload failed: filename=%s, "
            "format=%s, size=%s, error=%s",
            original_filename,
            file_format,
            file_size,
            str(exc),
        )

        if file_saved:
            storage_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Unable to process this file. "
                "Check backend logs for the actual error."
            ),
        ) from exc

    finally:
        await file.close()


@router.get(
    "",
    response_model=list[DatasetSummary],
)
def list_datasets(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = select(Dataset)

    if current_user.role != "admin":
        query = query.where(
            Dataset.owner_id == current_user.id
        )

    return db.scalars(
        query.order_by(
            Dataset.created_at.desc()
        )
    ).all()


@router.get(
    "/{dataset_id}",
    response_model=DatasetDetail,
)
def get_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_owned_dataset(
        dataset_id,
        current_user,
        db,
    )


@router.get(
    "/{dataset_id}/preview",
    response_model=DatasetPreview,
)
def preview_dataset(
    dataset_id: int,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if page < 1 or page_size < 1 or page_size > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid pagination parameters",
        )

    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db,
    )

    try:
        df = load_dataframe(
            dataset.storage_path,
            dataset.file_format,
        )

        result = get_preview(
            df,
            page,
            page_size,
        )

        return {
            "dataset_id": dataset.id,
            **result,
            "page": page,
            "page_size": page_size,
        }

    except Exception as exc:
        logger.exception(
            "Dataset preview failed: dataset_id=%s, error=%s",
            dataset_id,
            str(exc),
        )

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unable to read dataset. Check backend logs.",
        ) from exc


@router.get(
    "/{dataset_id}/quality",
    response_model=DatasetQuality,
)
def dataset_quality(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db,
    )

    try:
        df = load_dataframe(
            dataset.storage_path,
            dataset.file_format,
        )

        result = analyze_quality(df)

        return {
            "dataset_id": dataset.id,
            **result,
        }

    except Exception as exc:
        logger.exception(
            "Dataset quality analysis failed: "
            "dataset_id=%s, error=%s",
            dataset_id,
            str(exc),
        )

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unable to analyze dataset quality.",
        ) from exc


@router.patch(
    "/{dataset_id}",
    response_model=DatasetDetail,
)
def rename_dataset(
    dataset_id: int,
    data: DatasetRename,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db,
    )

    new_name = data.name.strip()

    if not new_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dataset name cannot be empty",
        )

    dataset.name = new_name

    db.commit()
    db.refresh(dataset)

    return dataset


@router.delete(
    "/{dataset_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dataset = get_owned_dataset(
        dataset_id,
        current_user,
        db,
    )

    storage_path = Path(
        dataset.storage_path
    )

    db.delete(dataset)
    db.commit()

    storage_path.unlink(missing_ok=True)
