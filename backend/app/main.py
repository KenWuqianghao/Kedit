from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import FAL_KEY
from app.routes import keyframes, projects, stickers

os.environ.setdefault("FAL_KEY", FAL_KEY)

app = FastAPI(title="Kedit API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router, prefix="/api/v1")
app.include_router(keyframes.router, prefix="/api/v1")
app.include_router(stickers.router, prefix="/api/v1")


@app.get("/health")
async def health():
    return {"status": "ok"}
