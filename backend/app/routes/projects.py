from __future__ import annotations

from fastapi import APIRouter, Form, UploadFile
from fastapi.responses import JSONResponse

from app.models import ProjectCreate, StyleReferenceUpdate
from app.storage import upload_image_file
from app.store import store

router = APIRouter(tags=["projects"])


@router.post("/projects")
async def create_project(body: ProjectCreate):
    project = store.create_project(body.name)
    return {"data": project}


@router.get("/projects")
async def list_projects():
    return {"data": store.list_projects()}


@router.get("/projects/{project_id}")
async def get_project(project_id: str):
    project = store.get_project(project_id)
    if not project:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Project not found"}},
        )
    return {"data": project}


@router.post("/projects/{project_id}/keyframes")
async def upload_keyframes(project_id: str, files: list[UploadFile]):
    project = store.get_project(project_id)
    if not project:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Project not found"}},
        )

    created = []
    for f in files:
        try:
            url = await upload_image_file(f)
        except Exception:
            return JSONResponse(
                status_code=502,
                content={
                    "error": {
                        "code": "storage_upload_failed",
                        "message": (
                            "Failed to upload keyframe to fal storage. "
                            "Check backend FAL_KEY configuration."
                        ),
                    }
                },
            )
        kf = store.add_keyframe(project_id, url)
        created.append(kf)
    return {"data": created}


@router.post("/projects/{project_id}/stickers")
async def upload_sticker(
    project_id: str,
    file: UploadFile,
    name: str = Form("Untitled"),
):
    project = store.get_project(project_id)
    if not project:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Project not found"}},
        )

    try:
        url = await upload_image_file(file)
    except Exception:
        return JSONResponse(
            status_code=502,
            content={
                "error": {
                    "code": "storage_upload_failed",
                    "message": (
                        "Failed to upload sticker to fal storage. "
                        "Check backend FAL_KEY configuration."
                    ),
                }
            },
        )
    sticker = store.add_sticker(project_id, name, url)
    return {"data": sticker}


@router.patch("/projects/{project_id}/style-reference")
async def update_style_reference(project_id: str, body: StyleReferenceUpdate):
    project = store.get_project(project_id)
    if not project:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Project not found"}},
        )
    project["style_reference_url"] = body.style_reference_url
    return {"data": project}
