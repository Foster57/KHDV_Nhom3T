
import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv

# ==========================================
# ENVIRONMENT
# ==========================================

BASE_DIR = Path(__file__).resolve().parents[1]
ENV_PATH = BASE_DIR / ".env"

load_dotenv(ENV_PATH, override=True)

# ==========================================
# APPLICATION IMPORTS
# ==========================================

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import (
    APP_NAME,
    API_PREFIX,
    FRONTEND_ORIGINS,
    validate_config
)

from app.db.session import Base, engine
from app.models import User

from app.api.routes import (
    auth,
    datasets,
    process_mining,
    users
)


# ==========================================
# LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    validate_config()

    # Initial development setup
    # Production deployments should use Alembic migrations
    Base.metadata.create_all(bind=engine)

    yield


# ==========================================
# FASTAPI APP
# ==========================================

app = FastAPI(
    title=APP_NAME,
    description="Backend API for Customer Journey Intelligence Platform",
    version="1.0.0",
    lifespan=lifespan
)


# ==========================================
# CORS
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"]
)


# ==========================================
# SYSTEM
# ==========================================

@app.get("/", tags=["System"])
def root():
    return {
        "name": APP_NAME,
        "version": "1.0.0",
        "status": "running",
        "documentation": "/docs",
        "health": "/health"
    }


@app.get("/health", tags=["System"])
def health_check():
    return {
        "status": "healthy",
        "application": APP_NAME
    }


# ==========================================
# API ROUTERS
# ==========================================

app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(datasets.router, prefix=API_PREFIX)
app.include_router(process_mining.router, prefix=API_PREFIX)
app.include_router(users.router, prefix=API_PREFIX)
