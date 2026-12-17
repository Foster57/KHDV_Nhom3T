
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from datetime import datetime

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.user import User
from app.models.dataset import Dataset


router = APIRouter(
    prefix="/users",
    tags=["User Management"]
)


# =========================================================
# SCHEMAS
# =========================================================

class UserAdminSummary(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime
    dataset_count: int

    model_config = ConfigDict(from_attributes=True)


class UserRoleUpdate(BaseModel):
    role: str = Field(
        min_length=1,
        max_length=20
    )


class UserStatusUpdate(BaseModel):
    is_active: bool


# =========================================================
# HELPERS
# =========================================================

def get_user_or_404(
    user_id: int,
    db: Session
) -> User:

    user = db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return user


def count_active_admins(db: Session) -> int:
    return db.scalar(
        select(func.count(User.id)).where(
            User.role == "admin",
            User.is_active.is_(True)
        )
    ) or 0


def ensure_another_active_admin_exists(
    db: Session,
    target_user: User
):
    if (
        target_user.role == "admin"
        and target_user.is_active
        and count_active_admins(db) <= 1
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove or deactivate the last active admin"
        )


# =========================================================
# LIST USERS
# =========================================================

@router.get(
    "",
    response_model=list[UserAdminSummary]
)
def list_users(
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin"))
):
    dataset_count = (
        select(func.count(Dataset.id))
        .where(Dataset.owner_id == User.id)
        .correlate(User)
        .scalar_subquery()
    )

    statement = (
        select(
            User,
            dataset_count.label("dataset_count")
        )
        .order_by(User.created_at.desc())
    )

    results = db.execute(statement).all()

    return [
        {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "is_active": user.is_active,
            "created_at": user.created_at,
            "dataset_count": count
        }
        for user, count in results
    ]


# =========================================================
# GET USER DETAIL
# =========================================================

@router.get(
    "/{user_id}",
    response_model=UserAdminSummary
)
def get_user_detail(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin"))
):
    user = get_user_or_404(user_id, db)

    dataset_count = db.scalar(
        select(func.count(Dataset.id)).where(
            Dataset.owner_id == user.id
        )
    ) or 0

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "dataset_count": dataset_count
    }


# =========================================================
# UPDATE USER ROLE
# =========================================================

@router.patch(
    "/{user_id}/role",
    response_model=UserAdminSummary
)
def update_user_role(
    user_id: int,
    data: UserRoleUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin"))
):
    if data.role not in {"admin", "analyst"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role must be either 'admin' or 'analyst'"
        )

    user = get_user_or_404(user_id, db)

    # Prevent changing your own role.
    if user.id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot change your own role"
        )

    if user.role == "admin" and data.role != "admin":
        ensure_another_active_admin_exists(db, user)

    user.role = data.role

    try:
        db.commit()
        db.refresh(user)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update user role"
        )

    dataset_count = db.scalar(
        select(func.count(Dataset.id)).where(
            Dataset.owner_id == user.id
        )
    ) or 0

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "dataset_count": dataset_count
    }


# =========================================================
# UPDATE USER STATUS
# =========================================================

@router.patch(
    "/{user_id}/status",
    response_model=UserAdminSummary
)
def update_user_status(
    user_id: int,
    data: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("admin"))
):
    user = get_user_or_404(user_id, db)

    # Prevent locking your own account.
    if user.id == current_admin.id and not data.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own account"
        )

    if user.is_active and not data.is_active:
        ensure_another_active_admin_exists(db, user)

    user.is_active = data.is_active

    try:
        db.commit()
        db.refresh(user)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update user status"
        )

    dataset_count = db.scalar(
        select(func.count(Dataset.id)).where(
            Dataset.owner_id == user.id
        )
    ) or 0

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "dataset_count": dataset_count
    }
