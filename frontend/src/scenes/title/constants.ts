// Resolución nativa 16:9 de Pixel Art 16-bit (480×270 -> escalado 100% nítido con image-rendering: pixelated)
export const SCENE_WIDTH = 480;
export const SCENE_HEIGHT = 270;

/** Dibuja un rectángulo alineado estrictamente a píxeles enteros. */
export function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color?: string
): void {
  if (color) ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Dibuja una elipse pixelada sin antialiasing (escaneo por filas de 1 px). */
export function pxEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color?: string
): void {
  if (color) ctx.fillStyle = color;
  const rxi = Math.max(1, Math.round(rx));
  const ryi = Math.max(1, Math.round(ry));
  const cxi = Math.round(cx);
  const cyi = Math.round(cy);

  for (let dy = -ryi; dy <= ryi; dy += 1) {
    const norm = dy / ryi;
    const span = Math.round(rxi * Math.sqrt(Math.max(0, 1 - norm * norm)));
    if (span > 0) {
      ctx.fillRect(cxi - span, cyi + dy, span * 2, 1);
    }
  }
}

/** Dibuja un círculo pixelado puro de radio entero. */
export function pxCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color?: string
): void {
  pxEllipse(ctx, cx, cy, r, r, color);
}

/**
 * Traza una banda de dithering Bayer 2×2 clásico entre dos colores pixel art
 * (suaviza transiciones de cielo y niebla sin romper la grilla pixelada).
 */
export function pxDitherBand(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  height: number,
  colorNext: string,
  density: 1 | 2 | 3
): void {
  ctx.fillStyle = colorNext;
  const y0 = Math.round(yStart);
  const y1 = Math.round(yStart + height);
  for (let y = y0; y < y1; y += 1) {
    for (let x = 0; x < SCENE_WIDTH; x += 2) {
      if (density === 1) {
        if ((y & 1) === 0 && (x & 3) === 0) ctx.fillRect(x, y, 1, 1);
      } else if (density === 2) {
        ctx.fillRect(x + (y & 1), y, 1, 1);
      } else {
        ctx.fillRect(x, y, 1, 1);
        if ((y & 1) === 0) ctx.fillRect(x + 1, y, 1, 1);
      }
    }
  }
}

export function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  _r: number
): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  const wi = Math.round(w);
  const hi = Math.round(h);
  if (wi <= 2 || hi <= 2) {
    ctx.fillRect(xi, yi, wi, hi);
    return;
  }
  ctx.fillRect(xi + 1, yi, wi - 2, hi);
  ctx.fillRect(xi, yi + 1, wi, hi - 2);
}
