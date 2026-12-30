from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.database import db
from app.services import dataset_service
from app.simulations.engine import summarize_simulation


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    db.init_db()
    dataset_service.seed_synthetic_datasets(seed=42)
    db.seed_baseline_scenario(summarize_simulation)
    yield


app = FastAPI(
    title="CityVerse API",
    description="Statistical Urban Digital Twin Simulation, Probability Lab, and PDF Reporting Backend",
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "CITYVERSE_CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
)
allow_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")
