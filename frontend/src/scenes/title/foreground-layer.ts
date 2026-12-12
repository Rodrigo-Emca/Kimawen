import { pxCircle, pxRect, SCENE_HEIGHT, SCENE_WIDTH } from './constants';
import type { Firefly, GrassBlade, SmokePuff } from './particles';

export function drawSmoke(
  ctx: CanvasRenderingContext2D,
  smoke: readonly SmokePuff[],
  parallaxX = 0
): void {
  const ox = Math.round(parallaxX * 0.65);
  for (const puff of smoke) {
    const t = puff.age / puff.maxAge;
    const radius = Math.max(2, Math.round(2 + t * 5));
    const alpha = Math.sin(t * Math.PI) * 0.42;
    if (alpha <= 0.04) continue;
    pxCircle(
      ctx,
      puff.x + ox,
      puff.y,
      radius,
      `rgba(255, 240, 220, ${alpha.toFixed(3)})`
    );
  }
}

export function drawForegroundMeadow(
  ctx: CanvasRenderingContext2D,
  grassBlades: readonly GrassBlade[],
  elapsed: number,
  parallaxX = 0
): void {
  const ox = Math.round(parallaxX * 1.05);

  // Franja oscura inferior de pasto en primer plano
  pxRect(ctx, 0, SCENE_HEIGHT - 10, SCENE_WIDTH, 10, 'rgba(30, 44, 24, 0.55)');

  for (const blade of grassBlades) {
    const sway = Math.round(Math.sin(elapsed * 2.1 + blade.phase) * 1.2);
    const bx = Math.round(blade.x + ox);
    const by = Math.round(blade.baseY);
    const h = blade.height;

    const midH = Math.ceil(h * 0.55);
    pxRect(ctx, bx, by - midH, 1, midH, blade.color);
    pxRect(ctx, bx + sway, by - h, 1, h - midH + 1, blade.color);

    if (blade.flowerColor) {
      pxRect(ctx, bx + sway - 1, by - h - 1, 2, 2, blade.flowerColor);
    }
  }
}

export function drawFireflies(
  ctx: CanvasRenderingContext2D,
  fireflies: readonly Firefly[],
  elapsed: number,
  parallaxX = 0
): void {
  const ox = Math.round(parallaxX * 0.85);
  for (const fly of fireflies) {
    const twinkle = 0.42 + Math.sin(elapsed * 2.6 + fly.phase) * 0.4;
    if (twinkle <= 0.1) continue;
    const fx = Math.round(fly.x + ox);
    const fy = Math.round(fly.y);
    const size = fly.radius >= 2 ? 2 : 1;

    // Halo pixelado en cruz de 1px alrededor de la luciérnaga
    ctx.fillStyle = `rgba(255, 224, 134, ${(0.35 * twinkle).toFixed(3)})`;
    ctx.fillRect(fx - 1, fy, size + 2, size);
    ctx.fillRect(fx, fy - 1, size, size + 2);

    ctx.fillStyle = `rgba(255, 250, 224, ${(0.95 * twinkle).toFixed(3)})`;
    ctx.fillRect(fx, fy, size, size);
  }
}

export function drawSubtlePixelGrain(_ctx: CanvasRenderingContext2D): void {
  // En resolución nativa 480×270 pixel-perfect no hace falta ruido superpuesto.
}
