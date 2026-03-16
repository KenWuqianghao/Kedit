from __future__ import annotations

import asyncio

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.models import PropagateStickerRequest, StickerEditRequest
from app.services.fal_service import run_sticker_edit
from app.store import store

router = APIRouter(tags=["stickers"])


@router.delete("/projects/{project_id}/stickers/{sticker_id}")
async def delete_sticker(project_id: str, sticker_id: str):
    ok = store.remove_sticker(project_id, sticker_id)
    if not ok:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Sticker not found"}},
        )
    return JSONResponse(status_code=204, content=None)


@router.post("/keyframes/{keyframe_id}/propagate-sticker")
async def propagate_sticker(keyframe_id: str, body: PropagateStickerRequest):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )

    project = store.get_project(kf["project_id"])
    if not project:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Project not found"}},
        )

    sem = asyncio.Semaphore(5)

    async def edit_one(target_kf: dict) -> dict | None:
        if target_kf["id"] == keyframe_id:
            return None
        async with sem:
            req = StickerEditRequest(
                sticker_id=body.sticker_id,
                transform=body.transform,
                prompt=body.prompt,
            )
            try:
                result = await run_sticker_edit(target_kf, req)
                old_url = target_kf["current_image_url"]
                target_kf["current_image_url"] = result["image_url"]
                target_kf.setdefault("history", []).append(old_url)
                return {"keyframe_id": target_kf["id"], "image_url": result["image_url"]}
            except Exception as exc:
                return {"keyframe_id": target_kf["id"], "error": str(exc)}

    tasks = [edit_one(k) for k in project["keyframes"]]
    results = await asyncio.gather(*tasks)
    return {"data": [r for r in results if r is not None]}
