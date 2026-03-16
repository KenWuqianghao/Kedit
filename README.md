# Kedit

Kedit is an AI keyframe editor for fast scene iteration.  
You can place stickers with geometric control, paint masks for inpainting, sketch rough ideas, and do full text-only frame edits.

## What It Does

- Project-based workflow with multiple keyframes and reusable sticker assets
- Two canvas editing modes:
  - `Select / Sticker`: drag, scale, rotate stickers, then run AI harmonization
  - `Brush`: inpaint masked regions or turn rough concept sketches into photoreal output
- Text prompt bar for frame-level edits (`prompt-edit`)
- Timeline operations:
  - `Undo`
  - `Revert to original`
  - `Propagate sticker to all frames`
- Optional style reference image at project level for style consistency
- Optional per-keyframe scene descriptions for stronger prompt context

## Current AI Model Mapping

| Feature | Endpoint |
|---|---|
| Sticker harmonization | `fal-ai/nano-banana-pro/edit` |
| Prompt edit (text-only) | `fal-ai/nano-banana-pro/edit` |
| Concept sketch | `fal-ai/nano-banana-pro/edit` |
| Brush inpaint | `fal-ai/flux-general/inpainting` |

## Tech Stack

### Backend

- FastAPI + Pydantic
- `fal-client` for model calls and file uploads
- Pillow for compositing/mask utilities
- `httpx` for image downloads
- `uv` for Python dependency/runtime workflow

### Frontend

- Next.js 16 App Router + React 19 + TypeScript
- `react-konva` + `konva` for sticker transforms
- Native HTML canvas for brush drawing
- `axios` for API client
- `sonner` for notifications
- `pnpm` for package management

## Repository Structure

```text
backend/
  app/
    main.py                 # FastAPI app entry
    models.py               # request schemas
    store.py                # in-memory project/keyframe/sticker store
    routes/                 # API routers
    services/               # AI + image processing services
    storage.py              # fal file upload wrappers
  scripts/
    test_fal_endpoints.py   # standalone endpoint test
    debug_sticker_pipeline.py

frontend/
  src/
    app/
      projects/[id]/page.tsx
    components/editor/      # canvas editors (Konva + brush)
    components/timeline/
    components/stickers/
    lib/api.ts              # typed API client
```

## Prerequisites

- Python `>=3.12`
- Node.js `>=18`
- [uv](https://docs.astral.sh/uv/)
- [pnpm](https://pnpm.io/)
- [fal.ai](https://fal.ai) API key

## Environment Variables

### Backend (`backend/.env`)

```env
FAL_KEY=your_fal_key_here
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_BASE=http://localhost:8000
```

## Local Development

### 1) Start backend

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

### 2) Start frontend

```bash
cd frontend
pnpm install
pnpm dev --port 3000
```

Open [http://localhost:3000](http://localhost:3000).

## Editing Workflow

1. Create project
2. Upload keyframes
3. Upload sticker assets (PNG with alpha recommended)
4. (Optional) set project style reference image
5. (Optional) write per-keyframe scene description in timeline
6. Edit frame:
   - Sticker mode: drag/transform sticker, then click `Apply Sticker to AI`
   - Brush mode: mask or sketch then apply
   - Text mode: type prompt in bottom input and click `Edit`
7. Use `Undo`, `Revert`, or `Propagate to All Frames`

## API Overview

All responses use `{"data": ...}` on success and `{"error": {...}}` on failure.

### Health

- `GET /health`

### Projects

- `POST /api/v1/projects`
- `GET /api/v1/projects`
- `GET /api/v1/projects/{project_id}`
- `POST /api/v1/projects/{project_id}/keyframes` (multipart `files`)
- `POST /api/v1/projects/{project_id}/stickers` (multipart `file`, `name`)
- `PATCH /api/v1/projects/{project_id}/style-reference`
- `DELETE /api/v1/projects/{project_id}/stickers/{sticker_id}`

### Keyframes

- `GET /api/v1/keyframes/{keyframe_id}`
- `POST /api/v1/keyframes/{keyframe_id}/sticker-edit`
- `POST /api/v1/keyframes/{keyframe_id}/brush-edit`
- `POST /api/v1/keyframes/{keyframe_id}/prompt-edit`
- `PATCH /api/v1/keyframes/{keyframe_id}/description`
- `POST /api/v1/keyframes/{keyframe_id}/undo`
- `POST /api/v1/keyframes/{keyframe_id}/revert`
- `POST /api/v1/keyframes/{keyframe_id}/propagate-sticker`

## Endpoint Implementation Details (Methods and Techniques)

This section explains how each endpoint is implemented under the hood, including model wiring, geometry handling, and style-reference behavior.

### `GET /health`

- Returns a static readiness payload from `app.main`.
- Used as a lightweight liveness probe for local/dev health checks.

### Project Endpoints

#### `POST /api/v1/projects`

- Creates a new in-memory project object via `store.create_project()`.
- Initializes `style_reference_url` to `null` so all generation endpoints can read one canonical style ref later.

#### `GET /api/v1/projects`

- Returns summarized project cards via `store.list_projects()`.
- Computes `keyframe_count` and `sticker_count` server-side to keep frontend logic simple.

#### `GET /api/v1/projects/{project_id}`

- Returns full project graph (keyframes + stickers + style ref).
- Uses consistent 404 JSON envelope for reliable frontend error handling.

#### `POST /api/v1/projects/{project_id}/keyframes`

- Accepts multipart `files`.
- Uploads each file directly to fal CDN (`upload_image_file` -> `fal_client.upload_async`) and persists returned URL.
- Technique: no local disk storage for media, reducing local path/static hosting complexity.
- Failure handling: storage errors mapped to `502 storage_upload_failed`.

#### `POST /api/v1/projects/{project_id}/stickers`

- Accepts multipart `file` + `name` (`Form` parsing).
- Upload pipeline is the same as keyframes (direct fal upload).
- Sticker metadata + `reference_image_url` are persisted in store for reuse across frames.

#### `PATCH /api/v1/projects/{project_id}/style-reference`

- Stores a project-level style reference URL.
- Technique: single source of style truth per project, automatically reused by multiple generation endpoints.

#### `DELETE /api/v1/projects/{project_id}/stickers/{sticker_id}`

- Deletes from both project sticker list and global sticker index.
- Returns `204` on success.

### Keyframe Endpoints

#### `GET /api/v1/keyframes/{keyframe_id}`

- Fetches keyframe entity and returns as-is from in-memory store.

#### `POST /api/v1/keyframes/{keyframe_id}/sticker-edit`

Implementation chain:

1. Validate keyframe/sticker existence.
2. Convert normalized transform to frame pixel space using `canvas_width/canvas_height` correction.
3. Build spatial constraints from transform + sticker geometry:
   - target center in pixel coordinates
   - target size estimate including rotation bbox
4. Call `fal-ai/nano-banana-pro/edit` for direct fusion:
   - image 1: original frame
   - image 2: sticker identity reference
   - optional image 3: project style reference
5. Validate output locality and retry once with stricter prompt if placement drifts.
6. Push old image into keyframe `history`, replace `current_image_url`.

Techniques used:

- Pure Gemini fusion (no mask-based post-composite patching).
- Prompt-level pixel-space placement constraints.
- Output locality validation + strict retry for positional reliability.
- API-level output-size guidance:
  - closest supported `aspect_ratio` chosen from input frame dimensions
  - `resolution` tier (`1K`/`2K`/`4K`) chosen from input frame long edge
  - no backend post-resize or crop
- Prompt augmentation with scene context (`scene_description`) when present.

Style reference behavior:

- If `project.style_reference_url` exists, it is appended to `image_urls` as an additional reference image.
- Prompt also includes explicit style-preservation instruction.

#### `POST /api/v1/keyframes/{keyframe_id}/brush-edit`

Dispatches by mode:

- `inpaint` -> `_run_inpaint`
- `concept` -> `_run_concept`

Both write result back to `current_image_url` and append old URL to `history`.

##### Inpaint mode (`_run_inpaint`)

- Endpoint model: `fal-ai/flux-general/inpainting`.
- Converts brush mask from base64 to binary mask resized to exact frame dimensions (`NEAREST`) via `resize_mask_to_match`.
- Sends `image_url + mask_url + prompt + strength`.

Technique:

- Mask passed as data URI to avoid extra asset-upload roundtrip.

Style reference behavior:

- Weak style conditioning only: style text is prepended to prompt.
- Style image itself is not passed to inpainting endpoint.

##### Concept mode (`_run_concept`)

- Endpoint model: `fal-ai/nano-banana-pro/edit`.
- First creates a translucent sketch overlay image (`composite_sketch`), then sends:
  - original frame
  - sketch-composited frame
  - optional style reference image
- Sets `aspect_ratio`/`resolution` from input frame dimensions (API-level size guidance).

Technique:

- Prompt frames sketch as positional/conceptual hint, not a line-art target, improving realism.

Style reference behavior:

- Strong style conditioning: style ref is passed as extra image in `image_urls`.

#### `POST /api/v1/keyframes/{keyframe_id}/prompt-edit`

- Endpoint model: `fal-ai/nano-banana-pro/edit`.
- Uses `full_prompt = style_instruction + scene_description + user_prompt`.
- Sends current image (+ optional style ref image) as model inputs.
- Sets `aspect_ratio`/`resolution` from input frame dimensions (API-level size guidance).

Technique:

- Text-only edits still inherit project style and scene context without requiring masks/sketches.

Style reference behavior:

- Strong style conditioning by appending style ref image to `image_urls`.

#### `PATCH /api/v1/keyframes/{keyframe_id}/description`

- Updates `scene_description` for the keyframe.
- Technique: stores editable semantic context that is later injected into sticker/concept/prompt generation prompts.

#### `POST /api/v1/keyframes/{keyframe_id}/undo`

- Pops from `history` stack into `current_image_url`.
- Returns `400 no_history` when history is empty.

#### `POST /api/v1/keyframes/{keyframe_id}/revert`

- Resets `current_image_url` to `original_image_url`.
- Clears `history` entirely.

### Sticker Propagation Endpoint

#### `POST /api/v1/keyframes/{keyframe_id}/propagate-sticker`

- Applies same sticker transform across sibling keyframes in the same project.
- Reuses the exact `run_sticker_edit` pipeline for each target frame.
- Runs with `asyncio.gather` + `Semaphore(5)` for bounded concurrency.
- Returns per-frame success/error records instead of failing all on one error.

Style reference behavior:

- Inherited automatically from `run_sticker_edit`, so propagation uses project style ref exactly like single-frame sticker edit.

### Style-Reference Summary Matrix

| Endpoint | Uses style ref as image input | Uses style ref text prompt hint |
|---|---|---|
| `sticker-edit` | Yes | Yes |
| `prompt-edit` | Yes | Yes |
| `brush-edit` (`concept`) | Yes | Yes |
| `brush-edit` (`inpaint`) | No | Yes |
| `propagate-sticker` | Yes (via `run_sticker_edit`) | Yes |

## Request Schema Highlights

### `sticker-edit`

```json
{
  "sticker_id": "string",
  "transform": {
    "x": 0.5,
    "y": 0.5,
    "scale_x": 1.0,
    "scale_y": 1.0,
    "rotation": 0
  },
  "prompt": "",
  "canvas_width": 768,
  "canvas_height": 432
}
```

### `brush-edit`

```json
{
  "mode": "inpaint | concept",
  "prompt": "string",
  "mask_image_b64": "data:image/png;base64,...",
  "sketch_image_b64": "data:image/png;base64,..."
}
```

### `prompt-edit`

```json
{
  "prompt": "describe desired frame edits"
}
```

## Style Reference Behavior

- Sticker edit: style reference is appended to `image_urls` when available
- Prompt edit: style reference is appended to `image_urls` when available
- Concept sketch: style reference is appended to `image_urls` when available
- Inpaint: style reference is applied as prompt guidance text (not passed as image)

## Design Notes

- Image assets are uploaded to fal storage/CDN via `fal_client.upload_async`
- Sticker fusion uses pure Gemini edit flow with spatial prompt constraints + validation retry
- Transform coordinates are normalized (`0..1`) for resolution-independent editing
- Gemini output size is guided via API (`aspect_ratio` + `resolution`), not backend crop/resize
- Propagation uses bounded concurrency (`Semaphore(5)`)
- Project and keyframe data are currently stored in-memory (`backend/app/store.py`)

## Standalone Debug Scripts

```bash
cd backend
uv run python scripts/test_fal_endpoints.py
uv run python scripts/debug_sticker_pipeline.py
```

## Troubleshooting

### `storage_upload_failed` on uploads

- Verify `FAL_KEY` in `backend/.env`
- Restart backend after key changes

### CORS errors in browser

- Ensure frontend runs on `http://localhost:3000`
- Ensure backend CORS allowlist includes that origin

### Generated image looks stretched in editor

- Frontend now computes viewport from actual image dimensions.
- If issue persists, hard refresh and retry to clear stale state.

### Undo does not work

- Undo only applies when `history` has entries (after successful edit operations)

## Limitations

- In-memory store: data resets when backend restarts
- No auth/multi-user permissions yet
- No persistent database yet
- Model output quality still depends on input asset quality and prompt quality

## Next Recommended Improvements

- Add persistent DB (Postgres/Supabase) for projects, keyframes, stickers
- Add background jobs + webhook callbacks for long generation tasks
- Add strict/soft sticker geometry lock toggle in UI
- Add export pipeline (sequence/video)
- Add automated tests for API contracts and canvas transforms
