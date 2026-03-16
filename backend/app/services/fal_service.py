from __future__ import annotations

import fal_client
from PIL import Image, ImageChops

from app.models import BrushEditRequest, PromptEditRequest, StickerEditRequest
from app.services.image_utils import (
    composite_sketch,
    download_image,
    resize_mask_to_match,
)


def _rotated_bbox_size(width: float, height: float, rotation_deg: float) -> tuple[int, int]:
    import math

    rad = math.radians(rotation_deg)
    cos_r = abs(math.cos(rad))
    sin_r = abs(math.sin(rad))
    bw = max(1, int(width * cos_r + height * sin_r))
    bh = max(1, int(width * sin_r + height * cos_r))
    return bw, bh


def _build_sticker_prompt(
    base_prompt: str,
    sticker_name: str,
    center_x: int,
    center_y: int,
    target_w: int,
    target_h: int,
    strict: bool,
) -> str:
    strict_tail = ""
    if strict:
        strict_tail = (
            "STRICT: Keep exactly one instance of the subject. "
            "Do not create duplicates. Do not alter global framing or crop. "
        )
    return (
        f"{base_prompt} "
        f"The subject is '{sticker_name}'. "
        f"Place the subject centered near ({center_x}px, {center_y}px) in image 1, "
        f"with approximate size {target_w}px by {target_h}px after perspective adaptation. "
        "Preserve the scene composition and camera framing. "
        "Integrate naturally with lighting, cast shadow, color temperature, and depth. "
        "Do not move the subject far from that location. "
        f"{strict_tail}"
    )


def _validate_sticker_position(
    frame_img: Image.Image,
    ai_img: Image.Image,
    center_x: int,
    center_y: int,
    target_w: int,
    target_h: int,
) -> bool:
    if ai_img.size != frame_img.size:
        ai_img = ai_img.resize(frame_img.size, Image.LANCZOS)

    fw, fh = frame_img.size
    diff = ImageChops.difference(ai_img.convert("RGB"), frame_img.convert("RGB")).convert("L")
    bw = diff.point(lambda p: 255 if p > 20 else 0)
    bbox = bw.getbbox()
    if not bbox:
        return False

    left, top, right, bottom = bbox
    region_w = max(1, right - left)
    region_h = max(1, bottom - top)

    # Reject full-image global edits that usually indicate coherence drift.
    if (region_w * region_h) > fw * fh * 0.70:
        return False

    # Changed-region center should be near requested sticker center.
    cx = (left + right) // 2
    cy = (top + bottom) // 2
    allowed_dx = max(int(target_w * 1.1), int(fw * 0.12))
    allowed_dy = max(int(target_h * 1.1), int(fh * 0.12))
    if abs(cx - center_x) > allowed_dx or abs(cy - center_y) > allowed_dy:
        return False

    # Most changes should happen near the target neighborhood.
    expand_w = max(int(target_w * 1.8), 40)
    expand_h = max(int(target_h * 1.8), 40)
    x1 = max(0, center_x - expand_w // 2)
    y1 = max(0, center_y - expand_h // 2)
    x2 = min(fw, center_x + expand_w // 2)
    y2 = min(fh, center_y + expand_h // 2)
    local = bw.crop((x1, y1, x2, y2))

    total_changed = sum(1 for p in bw.getdata() if p > 0)
    local_changed = sum(1 for p in local.getdata() if p > 0)
    if total_changed == 0:
        return False
    local_ratio = local_changed / total_changed
    return local_ratio >= 0.55


def _target_resolution(w: int, h: int) -> str:
    long_edge = max(w, h)
    if long_edge <= 1024:
        return "1K"
    if long_edge <= 2048:
        return "2K"
    return "4K"


async def run_sticker_edit(kf: dict, req: StickerEditRequest) -> dict:
    from app.store import store

    sticker = store.get_sticker(req.sticker_id)
    if not sticker:
        raise ValueError(f"Sticker {req.sticker_id} not found")
    project = store.get_project(kf["project_id"])

    frame_img = await download_image(kf["current_image_url"])
    fw, fh = frame_img.size
    target_aspect = _closest_aspect_ratio(fw, fh)
    target_resolution = _target_resolution(fw, fh)
    scale_x = req.transform.scale_x
    scale_y = req.transform.scale_y
    if req.canvas_width and req.canvas_height and req.canvas_width > 0 and req.canvas_height > 0:
        scale_x = req.transform.scale_x * (fw / req.canvas_width)
        scale_y = req.transform.scale_y * (fh / req.canvas_height)

    sticker_img = await download_image(sticker["reference_image_url"])
    sw, sh = sticker_img.size
    base_w = max(1, int(sw * scale_x))
    base_h = max(1, int(sh * scale_y))
    target_w, target_h = _rotated_bbox_size(base_w, base_h, req.transform.rotation)
    center_x = int(req.transform.x * fw)
    center_y = int(req.transform.y * fh)

    image_urls = [kf["current_image_url"], sticker["reference_image_url"]]
    if project and project.get("style_reference_url"):
        image_urls.append(project["style_reference_url"])

    style_instruction = ""
    if project and project.get("style_reference_url"):
        style_instruction = (
            "The last image is the master style reference for this scene. "
            "Maintain consistent visual style, lighting, materials, and color palette from it. "
        )

    scene_ctx = ""
    if kf.get("scene_description"):
        scene_ctx = f"Scene context: {kf['scene_description']}. "

    sticker_name = sticker.get("name", "character/object")
    base_prompt = req.prompt or (
        f"{style_instruction}"
        f"{scene_ctx}"
        f"Use image 2 as identity reference for the {sticker_name}. "
        "Blend the subject naturally into image 1 with coherent lighting, shadow, perspective, and depth."
    )
    prompt = _build_sticker_prompt(
        base_prompt=base_prompt,
        sticker_name=sticker_name,
        center_x=center_x,
        center_y=center_y,
        target_w=target_w,
        target_h=target_h,
        strict=False,
    )

    result = None
    for attempt in range(2):
        if attempt == 1:
            prompt = _build_sticker_prompt(
                base_prompt=base_prompt,
                sticker_name=sticker_name,
                center_x=center_x,
                center_y=center_y,
                target_w=target_w,
                target_h=target_h,
                strict=True,
            )
        result = await fal_client.subscribe_async(
            "fal-ai/nano-banana-pro/edit",
            arguments={
                "image_urls": image_urls,
                "prompt": prompt,
                "output_format": "png",
                "safety_tolerance": "6",
                "aspect_ratio": target_aspect,
                "resolution": target_resolution,
            },
        )
        ai_url = result["images"][0]["url"]
        ai_img = await download_image(ai_url)
        if _validate_sticker_position(
            frame_img=frame_img,
            ai_img=ai_img,
            center_x=center_x,
            center_y=center_y,
            target_w=target_w,
            target_h=target_h,
        ):
            return {
                "image_url": ai_url,
                "request_id": result.get("request_id"),
            }

    # Fallback to last model result if both attempts fail validation.
    assert result is not None
    return {
        "image_url": result["images"][0]["url"],
        "request_id": result.get("request_id"),
    }


def _closest_aspect_ratio(w: int, h: int) -> str:
    ratios = {
        "21:9": 21 / 9,
        "16:9": 16 / 9,
        "5:4": 5 / 4,
        "4:3": 4 / 3,
        "3:2": 3 / 2,
        "1:1": 1.0,
        "4:5": 4 / 5,
        "2:3": 2 / 3,
        "3:4": 3 / 4,
        "9:16": 9 / 16,
    }
    actual = w / h
    best = "16:9"
    best_diff = float("inf")
    for label, ratio in ratios.items():
        diff = abs(actual - ratio)
        if diff < best_diff:
            best_diff = diff
            best = label
    return best


async def run_prompt_edit(kf: dict, req: PromptEditRequest) -> dict:
    from app.store import store

    project = store.get_project(kf["project_id"])

    style_instruction = ""
    if project and project.get("style_reference_url"):
        style_instruction = (
            "The last image is the master style reference. "
            "Maintain consistent visual style, lighting, and color palette from it. "
        )

    scene_ctx = ""
    if kf.get("scene_description"):
        scene_ctx = f"Scene context: {kf['scene_description']}. "

    full_prompt = f"{style_instruction}{scene_ctx}{req.prompt}"
    frame_img = await download_image(kf["current_image_url"])
    fw, fh = frame_img.size
    target_aspect = _closest_aspect_ratio(fw, fh)
    target_resolution = _target_resolution(fw, fh)

    image_urls = [kf["current_image_url"]]
    if project and project.get("style_reference_url"):
        image_urls.append(project["style_reference_url"])

    result = await fal_client.subscribe_async(
        "fal-ai/nano-banana-pro/edit",
        arguments={
            "prompt": full_prompt,
            "image_urls": image_urls,
            "resolution": target_resolution,
            "output_format": "png",
            "safety_tolerance": "6",
            "aspect_ratio": target_aspect,
        },
    )

    return {
        "image_url": result["images"][0]["url"],
        "request_id": result.get("request_id"),
    }


async def run_brush_edit(kf: dict, req: BrushEditRequest) -> dict:
    if req.mode == "inpaint":
        return await _run_inpaint(kf, req)
    else:
        return await _run_concept(kf, req)


async def _run_inpaint(kf: dict, req: BrushEditRequest) -> dict:
    if not req.mask_image_b64:
        raise ValueError("mask_image_b64 is required for inpaint mode")

    frame_img = await download_image(kf["current_image_url"])
    fw, fh = frame_img.size

    mask_uri = resize_mask_to_match(req.mask_image_b64, fw, fh)

    from app.store import store
    project = store.get_project(kf["project_id"])

    prompt = req.prompt
    if project and project.get("style_reference_url"):
        prompt = (
            f"Maintain visual style consistency with the scene's established lighting and color palette. "
            f"{prompt}"
        )

    result = await fal_client.subscribe_async(
        "fal-ai/flux-general/inpainting",
        arguments={
            "image_url": kf["current_image_url"],
            "mask_url": mask_uri,
            "prompt": prompt,
            "strength": 0.85,
            "output_format": "png",
        },
    )

    return {
        "image_url": result["images"][0]["url"],
        "request_id": result.get("request_id"),
    }


async def _run_concept(kf: dict, req: BrushEditRequest) -> dict:
    if not req.sketch_image_b64:
        raise ValueError("sketch_image_b64 is required for concept mode")

    sketch_composite_url = await composite_sketch(
        kf["current_image_url"],
        req.sketch_image_b64,
    )

    from app.store import store
    project = store.get_project(kf["project_id"])

    style_instruction = ""
    if project and project.get("style_reference_url"):
        style_instruction = (
            "The last image is the master style reference. "
            "Maintain consistent visual style, lighting, and color palette from it. "
        )

    scene_ctx = ""
    if kf.get("scene_description"):
        scene_ctx = f"Scene context: {kf['scene_description']}. "

    full_prompt = (
        f"{style_instruction}"
        f"{scene_ctx}"
        f"{req.prompt}. "
        "The second image contains a rough sketch overlay — treat it as a positional "
        "and conceptual hint only. Do NOT reproduce the sketch lines. Render a "
        "photorealistic result that fits the scene's lighting, perspective, and style."
    )

    image_urls = [kf["current_image_url"], sketch_composite_url]
    if project and project.get("style_reference_url"):
        image_urls.append(project["style_reference_url"])
    frame_img = await download_image(kf["current_image_url"])
    fw, fh = frame_img.size
    target_aspect = _closest_aspect_ratio(fw, fh)
    target_resolution = _target_resolution(fw, fh)

    result = await fal_client.subscribe_async(
        "fal-ai/nano-banana-pro/edit",
        arguments={
            "prompt": full_prompt,
            "image_urls": image_urls,
            "resolution": target_resolution,
            "output_format": "png",
            "safety_tolerance": "6",
            "aspect_ratio": target_aspect,
        },
    )

    return {
        "image_url": result["images"][0]["url"],
        "request_id": result.get("request_id"),
    }
