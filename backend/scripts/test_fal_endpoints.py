#!/usr/bin/env python3
"""
Standalone test script for the three fal.ai endpoints used by Kedit.
Run with: uv run python scripts/test_fal_endpoints.py

Requires FAL_KEY to be set in .env or environment.
Uses public sample images from fal.ai examples.
"""
from __future__ import annotations

import asyncio
import os
import sys

from dotenv import load_dotenv

load_dotenv()

if not os.getenv("FAL_KEY"):
    print("ERROR: FAL_KEY not set. Add it to .env or export it.")
    sys.exit(1)

import fal_client

SAMPLE_IMAGE = "https://storage.googleapis.com/falserverless/example_inputs/image_kontext_inpaint.jpeg"
SAMPLE_REF = "https://storage.googleapis.com/falserverless/example_inputs/reference_kontext_inpaint.jpeg"
SAMPLE_MASK = "https://storage.googleapis.com/falserverless/example_inputs/mask_kontext_inpaint.png"
SAMPLE_INPAINT_IMAGE = "https://raw.githubusercontent.com/CompVis/latent-diffusion/main/data/inpainting_examples/overture-creations-5sI6fQgYIuo.png"
SAMPLE_INPAINT_MASK = "https://raw.githubusercontent.com/CompVis/latent-diffusion/main/data/inpainting_examples/overture-creations-5sI6fQgYIuo_mask.png"


async def test_kontext_inpaint():
    print("\n=== Test 1: flux-kontext-lora/inpaint ===")
    result = await fal_client.subscribe_async(
        "fal-ai/flux-kontext-lora/inpaint",
        arguments={
            "image_url": SAMPLE_IMAGE,
            "prompt": "A football lying on a field.",
            "reference_image_url": SAMPLE_REF,
            "mask_url": SAMPLE_MASK,
            "strength": 0.88,
            "output_format": "png",
        },
    )
    url = result["images"][0]["url"]
    print(f"  OK  output: {url}")
    print(f"  seed={result.get('seed')}  prompt={result.get('prompt')!r}")
    return True


async def test_flux_general_inpaint():
    print("\n=== Test 2: flux-general/inpainting ===")
    result = await fal_client.subscribe_async(
        "fal-ai/flux-general/inpainting",
        arguments={
            "image_url": SAMPLE_INPAINT_IMAGE,
            "mask_url": SAMPLE_INPAINT_MASK,
            "prompt": "A photo of a lion sitting on a stone bench",
            "strength": 0.85,
            "output_format": "png",
        },
    )
    url = result["images"][0]["url"]
    print(f"  OK  output: {url}")
    print(f"  seed={result.get('seed')}")
    return True


async def test_gemini_edit():
    print("\n=== Test 3: gemini-3-pro-image-preview/edit ===")
    result = await fal_client.subscribe_async(
        "fal-ai/gemini-3-pro-image-preview/edit",
        arguments={
            "prompt": "Add a small red bird perched on the bench. Photorealistic.",
            "image_urls": [SAMPLE_INPAINT_IMAGE],
            "resolution": "1K",
            "safety_tolerance": "4",
        },
    )
    url = result["images"][0]["url"]
    print(f"  OK  output: {url}")
    return True


async def test_upload():
    print("\n=== Test 0: fal_client.upload_async ===")
    from PIL import Image
    import io

    img = Image.new("RGB", (64, 64), (255, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    url = await fal_client.upload_async(buf.getvalue(), "image/png")
    print(f"  OK  uploaded: {url}")
    return True


async def main():
    passed = 0
    failed = 0

    for name, fn in [
        ("upload", test_upload),
        ("kontext_inpaint", test_kontext_inpaint),
        ("flux_general_inpaint", test_flux_general_inpaint),
        ("gemini_edit", test_gemini_edit),
    ]:
        try:
            await fn()
            passed += 1
        except Exception as e:
            print(f"\n  FAIL {name}: {e}")
            failed += 1

    print(f"\n{'='*40}")
    print(f"Results: {passed} passed, {failed} failed")


if __name__ == "__main__":
    asyncio.run(main())
