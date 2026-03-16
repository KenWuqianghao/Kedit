from __future__ import annotations

from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    name: str


class Transform(BaseModel):
    x: float = Field(ge=0, le=1, description="Normalized X position (0-1)")
    y: float = Field(ge=0, le=1, description="Normalized Y position (0-1)")
    scale_x: float = Field(default=1.0, gt=0)
    scale_y: float = Field(default=1.0, gt=0)
    rotation: float = Field(default=0.0, description="Rotation in degrees (clockwise)")


class StickerEditRequest(BaseModel):
    sticker_id: str
    transform: Transform
    prompt: str = ""
    canvas_width: int | None = None
    canvas_height: int | None = None


class BrushEditRequest(BaseModel):
    mode: str = Field(pattern="^(inpaint|concept)$")
    prompt: str
    mask_image_b64: str | None = Field(
        default=None, description="Base64 PNG for inpaint mask"
    )
    sketch_image_b64: str | None = Field(
        default=None, description="Base64 PNG for concept sketch"
    )


class PropagateStickerRequest(BaseModel):
    sticker_id: str
    transform: Transform
    prompt: str = ""


class StyleReferenceUpdate(BaseModel):
    style_reference_url: str


class PromptEditRequest(BaseModel):
    prompt: str
