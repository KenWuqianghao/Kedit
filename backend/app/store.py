from __future__ import annotations

import uuid
from datetime import datetime, timezone


class InMemoryStore:
    def __init__(self) -> None:
        self._projects: dict[str, dict] = {}
        self._keyframes: dict[str, dict] = {}
        self._stickers: dict[str, dict] = {}

    def create_project(self, name: str) -> dict:
        pid = uuid.uuid4().hex[:12]
        project = {
            "id": pid,
            "name": name,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "keyframes": [],
            "stickers": [],
            "style_reference_url": None,
        }
        self._projects[pid] = project
        return project

    def list_projects(self) -> list[dict]:
        return [
            {"id": p["id"], "name": p["name"], "created_at": p["created_at"],
             "keyframe_count": len(p["keyframes"]), "sticker_count": len(p["stickers"])}
            for p in self._projects.values()
        ]

    def get_project(self, project_id: str) -> dict | None:
        return self._projects.get(project_id)

    def add_keyframe(self, project_id: str, image_url: str) -> dict:
        project = self._projects[project_id]
        kid = uuid.uuid4().hex[:12]
        kf = {
            "id": kid,
            "project_id": project_id,
            "index": len(project["keyframes"]),
            "original_image_url": image_url,
            "current_image_url": image_url,
            "scene_description": "",
            "history": [],
        }
        project["keyframes"].append(kf)
        self._keyframes[kid] = kf
        return kf

    def get_keyframe(self, keyframe_id: str) -> dict | None:
        return self._keyframes.get(keyframe_id)

    def add_sticker(self, project_id: str, name: str, reference_image_url: str) -> dict:
        project = self._projects[project_id]
        sid = uuid.uuid4().hex[:12]
        sticker = {
            "id": sid,
            "project_id": project_id,
            "name": name,
            "reference_image_url": reference_image_url,
        }
        project["stickers"].append(sticker)
        self._stickers[sid] = sticker
        return sticker

    def get_sticker(self, sticker_id: str) -> dict | None:
        return self._stickers.get(sticker_id)

    def remove_sticker(self, project_id: str, sticker_id: str) -> bool:
        project = self._projects.get(project_id)
        if not project:
            return False
        before = len(project["stickers"])
        project["stickers"] = [s for s in project["stickers"] if s["id"] != sticker_id]
        if len(project["stickers"]) == before:
            return False
        self._stickers.pop(sticker_id, None)
        return True


store = InMemoryStore()
