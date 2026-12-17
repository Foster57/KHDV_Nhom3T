
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]

APP_NAME = "Customer Journey Intelligence Platform"
API_PREFIX = "/api/v1"

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{(BASE_DIR / 'customer_journey.db').as_posix()}"
)

SECRET_KEY = os.getenv("SECRET_KEY", "")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

FRONTEND_ORIGINS = os.getenv(
    "FRONTEND_ORIGINS",
    "http://localhost:5173"
).split(",")


def validate_config():
    if len(SECRET_KEY) < 32:
        raise RuntimeError(
            "SECRET_KEY must contain at least 32 characters. "
            "Please configure it in backend/.env"
        )
