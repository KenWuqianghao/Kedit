from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.models import BrushEditRequest, PromptEditRequest, StickerEditRequest
from app.services.fal_service import run_brush_edit, run_prompt_edit, run_sticker_edit
from app.store import store

router = APIRouter(tags=["keyframes"])


class SceneDescriptionUpdate(BaseModel):
    scene_description: str = ""


@router.get("/keyframes/{keyframe_id}")
async def get_keyframe(keyframe_id: str):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )
    return {"data": kf}


@router.post("/keyframes/{keyframe_id}/sticker-edit")
async def sticker_edit(keyframe_id: str, body: StickerEditRequest):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )

    try:
        result = await run_sticker_edit(kf, body)
    except Exception as exc:
        return JSONResponse(
            status_code=502,
            content={
                "error": {
                    "code": "fal_error",
                    "message": f"AI generation failed: {exc}",
                }
            },
        )

    old_url = kf["current_image_url"]
    kf["current_image_url"] = result["image_url"]
    kf.setdefault("history", []).append(old_url)

    return {"data": {"image_url": result["image_url"], "request_id": result.get("request_id")}}


@router.post("/keyframes/{keyframe_id}/brush-edit")
async def brush_edit(keyframe_id: str, body: BrushEditRequest):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )

    try:
        result = await run_brush_edit(kf, body)
    except Exception as exc:
        return JSONResponse(
            status_code=502,
            content={
                "error": {
                    "code": "fal_error",
                    "message": f"AI generation failed: {exc}",
                }
            },
        )

    old_url = kf["current_image_url"]
    kf["current_image_url"] = result["image_url"]
    kf.setdefault("history", []).append(old_url)

    return {"data": {"image_url": result["image_url"], "request_id": result.get("request_id")}}


@router.post("/keyframes/{keyframe_id}/prompt-edit")
async def prompt_edit(keyframe_id: str, body: PromptEditRequest):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )

    try:
        result = await run_prompt_edit(kf, body)
    except Exception as exc:
        return JSONResponse(
            status_code=502,
            content={
                "error": {
                    "code": "fal_error",
                    "message": f"AI generation failed: {exc}",
                }
            },
        )

    old_url = kf["current_image_url"]
    kf["current_image_url"] = result["image_url"]
    kf.setdefault("history", []).append(old_url)

    return {"data": {"image_url": result["image_url"], "request_id": result.get("request_id")}}


@router.post("/keyframes/{keyframe_id}/revert")
async def revert_keyframe(keyframe_id: str):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )

    kf["current_image_url"] = kf["original_image_url"]
    kf["history"] = []
    return {"data": kf}


@router.post("/keyframes/{keyframe_id}/undo")
async def undo_keyframe(keyframe_id: str):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )

    history: list[str] = kf.get("history", [])
    if not history:
        return JSONResponse(
            status_code=400,
            content={"error": {"code": "no_history", "message": "No edits to undo"}},
        )

    kf["current_image_url"] = history.pop()
    return {"data": kf}


@router.patch("/keyframes/{keyframe_id}/description")
async def update_description(keyframe_id: str, body: SceneDescriptionUpdate):
    kf = store.get_keyframe(keyframe_id)
    if not kf:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Keyframe not found"}},
        )
    kf["scene_description"] = body.scene_description
    return {"data": kf}
