export const PHOTO_VIEW = 240;
export const PHOTO_OUT = 160;
export const PHOTO_MAX_CHARS = 80_000;

const PHOTO_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

export function photoOk(value: string): boolean {
  return value.length === 0 || (value.length <= PHOTO_MAX_CHARS && PHOTO_RE.test(value));
}

export function cleanPhoto(value: unknown): string {
  return typeof value === "string" && photoOk(value) ? value : "";
}

export function coverScale(imgW: number, imgH: number, view = PHOTO_VIEW): number {
  if (imgW <= 0 || imgH <= 0) return 1;
  return Math.max(view / imgW, view / imgH);
}

/** Pan is clamped so the square always sits inside the picture. */
export function cropSource(
  imgW: number,
  imgH: number,
  zoom: number,
  panX: number,
  panY: number,
  view = PHOTO_VIEW,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = coverScale(imgW, imgH, view) * Math.max(zoom, 1);
  const maxX = Math.max(0, (imgW * scale - view) / 2);
  const maxY = Math.max(0, (imgH * scale - view) / 2);
  const x = Math.min(maxX, Math.max(-maxX, panX));
  const y = Math.min(maxY, Math.max(-maxY, panY));
  const dx = (view - imgW * scale) / 2 + x;
  const dy = (view - imgH * scale) / 2 + y;
  return { sx: -dx / scale, sy: -dy / scale, sw: view / scale, sh: view / scale };
}

export function imageFrame(
  imgW: number,
  imgH: number,
  zoom: number,
  panX: number,
  panY: number,
  view = PHOTO_VIEW,
): { sx: number; sy: number; sw: number; sh: number; width: number; height: number; left: number; top: number } {
  const source = cropSource(imgW, imgH, zoom, panX, panY, view);
  const scale = view / source.sw;
  return {
    ...source,
    width: imgW * scale,
    height: imgH * scale,
    left: -source.sx * scale,
    top: -source.sy * scale,
  };
}
