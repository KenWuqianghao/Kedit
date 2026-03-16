import type { Transform } from "./types";

export function normalizeTransform(
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  rotation: number,
  canvasWidth: number,
  canvasHeight: number,
): Transform {
  return {
    x: x / canvasWidth,
    y: y / canvasHeight,
    scale_x: scaleX,
    scale_y: scaleY,
    rotation,
  };
}
