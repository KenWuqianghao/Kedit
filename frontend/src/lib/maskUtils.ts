/**
 * Generate a binary mask from a brush canvas.
 * Any pixel with alpha > 10 becomes white (255), everything else black (0).
 */
export function generateBinaryMask(canvas: HTMLCanvasElement): string {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d")!;
  const src = ctx.getImageData(0, 0, w, h);

  const mask = document.createElement("canvas");
  mask.width = w;
  mask.height = h;
  const mctx = mask.getContext("2d")!;
  const dst = mctx.createImageData(w, h);

  for (let i = 0; i < src.data.length; i += 4) {
    const alpha = src.data[i + 3];
    const val = alpha > 10 ? 255 : 0;
    dst.data[i] = val;
    dst.data[i + 1] = val;
    dst.data[i + 2] = val;
    dst.data[i + 3] = 255;
  }

  mctx.putImageData(dst, 0, 0);
  return mask.toDataURL("image/png");
}

/**
 * Export a brush canvas as-is (preserving color information for concept sketches).
 */
export function canvasToBase64(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/png");
}
