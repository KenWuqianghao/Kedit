export interface Project {
  id: string;
  name: string;
  created_at: string;
  keyframes: Keyframe[];
  stickers: Sticker[];
  style_reference_url: string | null;
}

export interface ProjectSummary {
  id: string;
  name: string;
  created_at: string;
  keyframe_count: number;
  sticker_count: number;
}

export interface Keyframe {
  id: string;
  project_id: string;
  index: number;
  original_image_url: string;
  current_image_url: string;
  scene_description: string;
  history: string[];
}

export interface Sticker {
  id: string;
  project_id: string;
  name: string;
  reference_image_url: string;
}

export interface Transform {
  x: number;
  y: number;
  scale_x: number;
  scale_y: number;
  rotation: number;
}

export interface StickerInstance {
  instanceId: string;
  sticker: Sticker;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}

export type EditMode = "select" | "brush";
export type BrushMode = "inpaint" | "concept";
