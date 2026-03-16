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
- Sticker placement is deterministic first (Pillow composite), then AI harmonization is applied
- Sticker core can be restored from deterministic composite to reduce AI geometry drift
- Transform coordinates are normalized (`0..1`) for resolution-independent editing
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
