## Learned User Preferences
- Prefer `uv` for Python dependency/runtime management.
- Prefer `pnpm` for frontend package management.
- Prefer shipping complete end-to-end implementation over partial analysis when asking to implement a plan.
- Value standout take-home quality, especially stronger frontend polish and "wow" enhancements.
- Comfortable with Chinese-language planning and technical discussion.
- When debugging, prefer building standalone test scripts that exercise the API directly over iterative UI reproduce-and-log cycles.
- Prioritize verifying data correctness at API boundaries before investigating model quality or UI rendering.
- When a model/endpoint fundamentally doesn't work for a use case, switch endpoints rather than adding post-processing workarounds.

## Learned Workspace Facts
- Workspace project is `Kedit`, a full-stack app with FastAPI backend and Next.js frontend.
- Backend integrates with `fal.ai` for image workflows and depends on a valid `FAL_KEY`.
- Frontend and backend run locally at `http://localhost:3000` and `http://localhost:8000` during development.
- Test media assets are stored under `test-assets/frames` and `test-assets/stickers`.
- Sticker mode now uses `fal-ai/flux-pro/kontext/max/multi` with red-box position markers instead of the failed `flux-kontext-lora/inpaint` which consistently removed stickers from masked regions.
- `flux-pro/kontext/max/multi` accepts `image_urls` (list) + `prompt` (string) with no mask parameter; position is conveyed via a red rectangle drawn on the frame image.
- Brush inpaint uses `fal-ai/flux-general/inpainting` with `mask_url` (not `mask_image_url`); this works correctly and must not be changed.
- Sticker transforms from the frontend canvas (768x432) must be scale-normalized to the actual image dimensions (e.g. 1920x1080) before Pillow compositing.
- Project has `style_reference_url` and keyframes have `scene_description` fields that are injected into fal prompts/image_urls for consistency.
