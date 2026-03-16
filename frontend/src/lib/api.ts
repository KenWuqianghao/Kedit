import axios from "axios";
import type {
  Keyframe,
  Project,
  ProjectSummary,
  Sticker,
  Transform,
} from "./types";

const client = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000",
  timeout: 120_000,
});

function unwrap<T>(res: { data: { data: T } }): T {
  return res.data.data;
}

export async function createProject(name: string): Promise<Project> {
  return unwrap(await client.post("/api/v1/projects", { name }));
}

export async function listProjects(): Promise<ProjectSummary[]> {
  return unwrap(await client.get("/api/v1/projects"));
}

export async function getProject(id: string): Promise<Project> {
  return unwrap(await client.get(`/api/v1/projects/${id}`));
}

export async function uploadKeyframes(
  projectId: string,
  files: File[],
): Promise<Keyframe[]> {
  const form = new FormData();
  files.forEach((f) => form.append("files", f));
  return unwrap(await client.post(`/api/v1/projects/${projectId}/keyframes`, form));
}

export async function uploadSticker(
  projectId: string,
  file: File,
  name: string,
): Promise<Sticker> {
  const form = new FormData();
  form.append("file", file);
  form.append("name", name);
  return unwrap(
    await client.post(`/api/v1/projects/${projectId}/stickers`, form),
  );
}

export async function stickerEdit(
  keyframeId: string,
  stickerId: string,
  transform: Transform,
  prompt: string,
  canvasWidth?: number,
  canvasHeight?: number,
): Promise<{ image_url: string; request_id?: string }> {
  return unwrap(
    await client.post(
      `/api/v1/keyframes/${keyframeId}/sticker-edit`,
      {
        sticker_id: stickerId,
        transform,
        prompt,
        canvas_width: canvasWidth,
        canvas_height: canvasHeight,
      },
      { timeout: 300_000 },
    ),
  );
}

export async function brushEdit(
  keyframeId: string,
  mode: "inpaint" | "concept",
  prompt: string,
  imageB64: string,
): Promise<{ image_url: string; request_id?: string }> {
  const body: Record<string, string> = { mode, prompt };
  if (mode === "inpaint") {
    body.mask_image_b64 = imageB64;
  } else {
    body.sketch_image_b64 = imageB64;
  }
  return unwrap(
    await client.post(`/api/v1/keyframes/${keyframeId}/brush-edit`, body),
  );
}

export async function promptEdit(
  keyframeId: string,
  prompt: string,
): Promise<{ image_url: string; request_id?: string }> {
  return unwrap(
    await client.post(
      `/api/v1/keyframes/${keyframeId}/prompt-edit`,
      { prompt },
      { timeout: 300_000 },
    ),
  );
}

export async function revertKeyframe(keyframeId: string): Promise<Keyframe> {
  return unwrap(await client.post(`/api/v1/keyframes/${keyframeId}/revert`));
}

export async function undoKeyframe(keyframeId: string): Promise<Keyframe> {
  return unwrap(await client.post(`/api/v1/keyframes/${keyframeId}/undo`));
}

export async function propagateSticker(
  keyframeId: string,
  stickerId: string,
  transform: Transform,
  prompt: string,
) {
  return unwrap(
    await client.post(`/api/v1/keyframes/${keyframeId}/propagate-sticker`, {
      sticker_id: stickerId,
      transform,
      prompt,
    }),
  );
}

export async function updateStyleReference(
  projectId: string,
  styleReferenceUrl: string,
): Promise<Project> {
  return unwrap(
    await client.patch(`/api/v1/projects/${projectId}/style-reference`, {
      style_reference_url: styleReferenceUrl,
    }),
  );
}

export async function updateSceneDescription(
  keyframeId: string,
  sceneDescription: string,
): Promise<Keyframe> {
  return unwrap(
    await client.patch(`/api/v1/keyframes/${keyframeId}/description`, {
      scene_description: sceneDescription,
    }),
  );
}
