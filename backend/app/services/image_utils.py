from __future__ import annotations

import base64
import io
import math

import httpx
from PIL import Image, ImageDraw, ImageFilter

from app.storage import upload_image

_http = httpx.AsyncClient(timeout=30)


async def download_image(url: str) -> Image.Image:
    resp = await _http.get(url)
    resp.raise_for_status()
    return Image.open(io.BytesIO(resp.content)).convert("RGBA")


def decode_b64_image(b64: str) -> Image.Image:
    raw = b64.split(",")[-1]
    data = base64.b64decode(raw)
    return Image.open(io.BytesIO(data)).convert("RGBA")


def image_to_b64_data_uri(img: Image.Image, fmt: str = "PNG") -> str:
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    encoded = base64.b64encode(buf.getvalue()).decode()
    mime = "image/png" if fmt == "PNG" else "image/jpeg"
    return f"data:{mime};base64,{encoded}"


def image_to_bytes(img: Image.Image, fmt: str = "PNG") -> bytes:
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


async def draw_position_marker(
    frame_url: str,
    sticker_url: str,
    x_norm: float,
    y_norm: float,
    scale_x: float,
    scale_y: float,
    rotation: float,
) -> str:
    """
    Draw a red rectangle on the frame at the sticker position to guide the model.
    Returns the marked frame URL.
    """
    frame = await download_image(frame_url)
    sticker = await download_image(sticker_url)
    fw, fh = frame.size
    sw, sh = sticker.size

    target_w = max(1, int(sw * scale_x))
    target_h = max(1, int(sh * scale_y))

    cx = x_norm * fw
    cy = y_norm * fh

    hw, hh = target_w / 2, target_h / 2
    corners = [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]

    rad = math.radians(-rotation)
    cos_r, sin_r = math.cos(rad), math.sin(rad)
    rotated_corners = [
        (cx + x * cos_r - y * sin_r, cy + x * sin_r + y * cos_r)
        for x, y in corners
    ]

    marked = frame.convert("RGBA").copy()
    polygon = [(int(x), int(y)) for x, y in rotated_corners]

    overlay = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    overlay_draw = ImageDraw.Draw(overlay)
    overlay_draw.polygon(polygon, fill=(255, 0, 0, 50))

    marked = Image.alpha_composite(marked, overlay)

    draw = ImageDraw.Draw(marked)
    border_width = max(5, min(fw, fh) // 150)
    for i in range(4):
        x1, y1 = polygon[i]
        x2, y2 = polygon[(i + 1) % 4]
        draw.line([(x1, y1), (x2, y2)], fill=(255, 0, 0, 255), width=border_width)

    out_bytes = image_to_bytes(marked.convert("RGB"))
    return await upload_image(out_bytes, "image/png")


async def composite_sticker(
    frame_url: str,
    sticker_url: str,
    x_norm: float,
    y_norm: float,
    scale_x: float,
    scale_y: float,
    rotation: float,
) -> tuple[str, str, str]:
    """
    Paste a sticker onto a frame with alpha edge feathering.
    Returns (composite_url, blend_mask_data_uri, core_mask_data_uri).
    Used as Pillow fallback when fal call fails.
    """
    frame = await download_image(frame_url)
    sticker = await download_image(sticker_url)

    fw, fh = frame.size
    sw, sh = sticker.size

    target_w = max(1, int(sw * scale_x))
    target_h = max(1, int(sh * scale_y))
    sticker = sticker.resize((target_w, target_h), Image.LANCZOS)

    if abs(rotation) > 0.1:
        sticker = sticker.rotate(-rotation, expand=True, resample=Image.BICUBIC)

    px = int(x_norm * fw)
    py = int(y_norm * fh)

    paste_x = px - sticker.width // 2
    paste_y = py - sticker.height // 2

    composite = frame.copy()
    composite.paste(sticker, (paste_x, paste_y), sticker)

    sticker_alpha = sticker.split()[-1]

    alpha_binary = sticker_alpha.point(lambda p: 255 if p > 10 else 0)
    padding_px = max(8, min(sticker.width, sticker.height) // 8)
    alpha_padded = alpha_binary.filter(ImageFilter.MaxFilter(padding_px * 2 + 1))

    blend_mask = Image.new("L", (fw, fh), 0)
    blend_mask.paste(alpha_padded, (paste_x, paste_y))
    blend_mask_rgb = Image.merge("RGB", (blend_mask, blend_mask, blend_mask))

    core_mask = Image.new("L", (fw, fh), 0)
    core_mask.paste(alpha_binary, (paste_x, paste_y))
    core_mask_rgb = Image.merge("RGB", (core_mask, core_mask, core_mask))

    comp_bytes = image_to_bytes(composite.convert("RGB"))
    comp_url = await upload_image(comp_bytes, "image/png")

    blend_mask_uri = image_to_b64_data_uri(blend_mask_rgb)
    core_mask_uri = image_to_b64_data_uri(core_mask_rgb)

    return comp_url, blend_mask_uri, core_mask_uri


async def restore_sticker_core(
    ai_url: str,
    composite_url: str,
    blend_mask_b64: str,
    core_mask_b64: str,
) -> str:
    """
    Keep AI harmonization, but lock sticker core geometry/size to the
    deterministic Pillow composite.
    """
    ai_img = await download_image(ai_url)
    comp_img = await download_image(composite_url)
    if ai_img.size != comp_img.size:
        ai_img = ai_img.resize(comp_img.size, Image.LANCZOS)

    blend_mask = decode_b64_image(blend_mask_b64).convert("L")
    core_mask = decode_b64_image(core_mask_b64).convert("L")
    if blend_mask.size != comp_img.size:
        blend_mask = blend_mask.resize(comp_img.size, Image.NEAREST)
    if core_mask.size != comp_img.size:
        core_mask = core_mask.resize(comp_img.size, Image.NEAREST)

    # Allow AI edits only near sticker neighborhood (edge/shadow band).
    blend_mask_soft = blend_mask.filter(ImageFilter.GaussianBlur(radius=6))
    local_merged = Image.composite(ai_img, comp_img, blend_mask_soft)

    # Slightly blur core edge to avoid hard patch boundaries, and keep
    # deterministic sticker geometry/scale from Pillow composite.
    core_mask_soft = core_mask.filter(ImageFilter.GaussianBlur(radius=1.5))
    merged = Image.composite(comp_img, local_merged, core_mask_soft)

    out_bytes = image_to_bytes(merged.convert("RGB"))
    return await upload_image(out_bytes, "image/png")


async def composite_sketch(
    frame_url: str,
    sketch_b64: str,
    opacity: float = 0.65,
) -> str:
    """
    Overlay a translucent sketch onto a keyframe.
    Returns the composite image URL.
    """
    frame = await download_image(frame_url)
    sketch = decode_b64_image(sketch_b64)

    sketch = sketch.resize(frame.size, Image.LANCZOS)

    r, g, b, a = sketch.split()
    a = a.point(lambda p: int(p * opacity))
    sketch = Image.merge("RGBA", (r, g, b, a))

    result = frame.copy()
    result = Image.alpha_composite(result, sketch)

    out_bytes = image_to_bytes(result.convert("RGB"))
    return await upload_image(out_bytes, "image/png")


def resize_mask_to_match(mask_b64: str, target_w: int, target_h: int) -> str:
    """
    Decode a base64 mask, resize to match the target dimensions, return as data URI.
    Uses NEAREST interpolation to keep the mask binary.
    """
    mask = decode_b64_image(mask_b64).convert("L")
    mask = mask.resize((target_w, target_h), Image.NEAREST)

    binary = mask.point(lambda p: 255 if p > 10 else 0)
    rgb_mask = Image.merge("RGB", (binary, binary, binary))
    return image_to_b64_data_uri(rgb_mask)
