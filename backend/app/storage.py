from __future__ import annotations

import fal_client
from fastapi import UploadFile


async def upload_image(data: bytes, content_type: str = "image/png") -> str:
    """Upload raw bytes to fal CDN, return public URL."""
    return await fal_client.upload_async(data, content_type)


async def upload_image_file(file: UploadFile) -> str:
    """Upload a FastAPI UploadFile to fal CDN."""
    data = await file.read()
    ct = file.content_type or "image/png"
    return await fal_client.upload_async(data, ct)
