#!/usr/bin/env python3
"""
Test the Kontext Max/Multi sticker pipeline with red-box position markers.

Usage: cd backend && uv run python scripts/debug_sticker_pipeline.py
"""
from __future__ import annotations

import asyncio
import io
import math
import os
import sys

from dotenv import load_dotenv

load_dotenv()

if not os.getenv("FAL_KEY"):
    print("ERROR: FAL_KEY not set")
    sys.exit(1)

import fal_client
import httpx
from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "debug_output")
os.makedirs(OUT_DIR, exist_ok=True)

FRAME_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "test-assets", "frames", "frame-park-golden-hour.jpg")
STICKER_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "test-assets", "stickers", "sticker-rocket.png")


def save(img: Image.Image, name: str) -> str:
    path = os.path.join(OUT_DIR, name)
    img.save(path)
    print(f"  Saved: {path} ({img.size[0]}x{img.size[1]})")
    return path


def img_to_bytes(img: Image.Image, fmt: str = "PNG") -> bytes:
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


async def upload(data: bytes, ct: str = "image/png") -> str:
    url = await fal_client.upload_async(data, ct)
    print(f"  Uploaded -> {url}")
    return url


async def main():
    print("=" * 60)
    print("Step 1: Load frame and sticker")
    print("=" * 60)
    frame = Image.open(FRAME_PATH).convert("RGB")
    sticker = Image.open(STICKER_PATH).convert("RGBA")
    fw, fh = frame.size
    sw, sh = sticker.size
    print(f"  Frame: {fw}x{fh}, Sticker: {sw}x{sh}")

    print("\n" + "=" * 60)
    print("Step 2: Draw red position marker on frame")
    print("=" * 60)
    scale = 4.0
    target_w = int(sw * scale)
    target_h = int(sh * scale)
    cx, cy = fw // 2, fh // 2
    hw, hh = target_w / 2, target_h / 2
    corners = [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)]
    polygon = [(int(cx + x), int(cy + y)) for x, y in corners]

    marked = frame.copy()
    draw = ImageDraw.Draw(marked)
    for i in range(4):
        draw.line([polygon[i], polygon[(i + 1) % 4]], fill=(255, 50, 50), width=4)
    save(marked, "marked_frame.png")

    print("\n" + "=" * 60)
    print("Step 3: Upload marked frame + sticker reference")
    print("=" * 60)
    marked_url = await upload(img_to_bytes(marked))
    sticker_url = await upload(img_to_bytes(sticker))

    print("\n" + "=" * 60)
    print("Step 4: Call flux-pro/kontext/max/multi")
    print("=" * 60)
    prompt = (
        "Place the character/object from image 2 inside the red rectangle marked in image 1. "
        "Remove the red rectangle in the final output. "
        "The character should adopt a pose and state that is natural for the surrounding environment. "
        "Maintain the character's identity, clothing, and appearance from image 2. "
        "Match the scene's lighting and perspective."
    )
    print(f"  prompt: {prompt[:100]}...")
    print(f"  image_urls: [marked_frame, sticker_ref]")

    try:
        result = await fal_client.subscribe_async(
            "fal-ai/flux-pro/kontext/max/multi",
            arguments={
                "image_urls": [marked_url, sticker_url],
                "prompt": prompt,
                "guidance_scale": 3.5,
                "output_format": "png",
                "safety_tolerance": "6",
                "aspect_ratio": "16:9",
            },
        )
        out_url = result["images"][0]["url"]
        print(f"  Output URL: {out_url}")
        async with httpx.AsyncClient() as c:
            r = await c.get(out_url)
            out = Image.open(io.BytesIO(r.content))
            save(out, "kontext_max_multi_output.png")
            print(f"  Output size: {out.size}")
    except Exception as e:
        print(f"  FAILED: {e}")

    print("\n" + "=" * 60)
    print(f"All artifacts saved to: {OUT_DIR}")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())
