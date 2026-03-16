from __future__ import annotations

import fal_client

from app.models import BrushEditRequest, PromptEditRequest, StickerEditRequest
from app.services.image_utils import (
    composite_sketch,
    composite_sticker,
    download_image,
    restore_sticker_core,
    resize_mask_to_match,
)


async def run_sticker_edit(kf: dict, req: StickerEditRequest) -> dict:
    from app.store import store

    sticker = store.get_sticker(req.sticker_id)
    if not sticker:
        raise ValueError(f"Sticker {req.sticker_id} not found")
    project = store.get_project(kf["project_id"])

    frame_img = await download_image(kf["current_image_url"])
    fw, fh = frame_img.size
    scale_x = req.transform.scale_x
    scale_y = req.transform.scale_y
    if req.canvas_width and req.canvas_height and req.canvas_width > 0 and req.canvas_height > 0:
        scale_x = req.transform.scale_x * (fw / req.canvas_width)
        scale_y = req.transform.scale_y * (fh / req.canvas_height)

    comp_url, _, core_mask_uri = await composite_sticker(
        frame_url=kf["current_image_url"],
        sticker_url=sticker["reference_image_url"],
        x_norm=req.transform.x,
        y_norm=req.transform.y,
        scale_x=scale_x,
        scale_y=scale_y,
        rotation=req.transform.rotation,
    )

    image_urls = [comp_url, sticker["reference_image_url"]]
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
    prompt = req.prompt or (
        f"{style_instruction}"
        f"{scene_ctx}"
        f"Image 1 already contains the {sticker_name} composited at the correct position and size. "
        f"DO NOT move, resize, or reposition the {sticker_name}. Keep it exactly where it is. "
        f"Your job is ONLY to harmonize the {sticker_name} into the scene: "
        f"add realistic cast shadows beneath it, match the scene's lighting direction and color temperature on the {sticker_name}, "
        f"blend its edges naturally with the background, and apply consistent depth-of-field. "
        f"Use image 2 as the identity reference to preserve the {sticker_name}'s appearance. "
        f"Do not change the background. Output a single cohesive photograph."
    )

    result = await fal_client.subscribe_async(
        "fal-ai/nano-banana-pro/edit",
        arguments={
            "image_urls": image_urls,
            "prompt": prompt,
            "output_format": "png",
            "safety_tolerance": "6",
            "aspect_ratio": "auto",
            "resolution": "2K",
        },
    )
    ai_url = result["images"][0]["url"]
    final_url = await restore_sticker_core(
        ai_url=ai_url,
        composite_url=comp_url,
        core_mask_b64=core_mask_uri,
    )
    return {
        "image_url": final_url,
        "request_id": result.get("request_id"),
    }


def _closest_aspect_ratio(w: int, h: int) -> str:
    ratios = {
        "21:9": 21 / 9,
        "16:9": 16 / 9,
        "4:3": 4 / 3,
        "3:2": 3 / 2,
        "1:1": 1.0,
        "2:3": 2 / 3,
        "3:4": 3 / 4,
        "9:16": 9 / 16,
        "9:21": 9 / 21,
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

    image_urls = [kf["current_image_url"]]
    if project and project.get("style_reference_url"):
        image_urls.append(project["style_reference_url"])

    result = await fal_client.subscribe_async(
        "fal-ai/nano-banana-pro/edit",
        arguments={
            "prompt": full_prompt,
            "image_urls": image_urls,
            "resolution": "2K",
            "output_format": "png",
            "safety_tolerance": "6",
            "aspect_ratio": "auto",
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

    result = await fal_client.subscribe_async(
        "fal-ai/nano-banana-pro/edit",
        arguments={
            "prompt": full_prompt,
            "image_urls": image_urls,
            "resolution": "2K",
            "output_format": "png",
            "safety_tolerance": "6",
            "aspect_ratio": "auto",
        },
    )

    return {
        "image_url": result["images"][0]["url"],
        "request_id": result.get("request_id"),
    }
