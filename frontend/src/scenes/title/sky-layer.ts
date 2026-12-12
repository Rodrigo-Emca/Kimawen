import { pxCircle, pxDitherBand, pxEllipse, pxRect, SCENE_WIDTH } from './constants';
import type { Bird, Cloud, Star } from './particles';

/**
 * Cielo 16-bit con bandas escalonadas y dithering Bayer 2×2:
 * azul crepuscular arriba -> lavanda -> rosa dorado -> durazno -> oro luminoso en el horizonte.
 */
export function drawSky(ctx: CanvasRenderingContext2D): void {
  const bands: ReadonlyArray<{ y: number; h: number; color: string; next?: string }> = [
    { y: 0, h: 24, color: '#2b365c', next: '#444e7a' },
    { y: 24, h: 24, color: '#444e7a', next: '#6e5e8c' },
    { y: 48, h: 22, color: '#6e5e8c', next: '#a86e8a' },
    { y: 70, h: 22, color: '#a86e8a', next: '#d98a82' },
    { y: 92, h: 22, color: '#d98a82', next: '#f0b284' },
    { y: 114, h: 22, color: '#f0b284', next: '#f9d59a' },
    { y: 136, h: 36, color: '#f9d59a' },
  ];

  for (const band of bands) {
    pxRect(ctx, 0, band.y, SCENE_WIDTH, band.h, band.color);
    if (band.next) {
      pxDitherBand(ctx, band.y + band.h - 6, 2, band.next, 1);
      pxDitherBand(ctx, band.y + band.h - 4, 2, band.next, 2);
      pxDitherBand(ctx, band.y + band.h - 2, 2, band.next, 3);
    }
  }
}

/**
 * Estrellas puntuales en el cenit y sol pixelado dorado-rosa sobre la cordillera.
 */
export function drawStarsAndSun(
  ctx: CanvasRenderingContext2D,
  stars: readonly Star[],
  elapsed: number,
  parallaxX = 0
): void {
  for (const star of stars) {
    const blink = Math.sin(elapsed * 2.2 + star.phase);
    if (blink < -0.55) continue;
    const sx = Math.round(star.x + parallaxX * 0.08);
    const sy = Math.round(star.y);
    pxRect(ctx, sx, sy, 1, 1, blink > 0.45 ? '#fff7e0' : '#d8c9e8');
    if (blink > 0.72) {
      pxRect(ctx, sx - 1, sy, 3, 1, 'rgba(255, 245, 214, 0.45)');
      pxRect(ctx, sx, sy - 1, 1, 3, 'rgba(255, 245, 214, 0.45)');
    }
  }

  // Sol cálido pixelado con anillos concéntricos suaves
  const sunX = Math.round(332 + parallaxX * 0.12);
  const sunY = 98;
  pxCircle(ctx, sunX, sunY, 34, 'rgba(252, 218, 152, 0.22)');
  pxCircle(ctx, sunX, sunY, 24, 'rgba(254, 232, 178, 0.36)');
  pxCircle(ctx, sunX, sunY, 15, '#fce5ae');
  pxCircle(ctx, sunX, sunY, 11, '#fff7dc');
}

/**
 * Nubes pixel art esponjosas bañadas en rosa dorado por el sol:
 * base malva sombreada, cuerpo salmón-rosa y cresta dorada crema.
 */
export function drawClouds(
  ctx: CanvasRenderingContext2D,
  clouds: readonly Cloud[],
  parallaxX = 0
): void {
  for (const cloud of clouds) {
    const cx = Math.round(cloud.x + parallaxX * 0.18);
    const cy = Math.round(cloud.y);
    const sc = cloud.scale;

    // 1) Base plana sombreada en violeta-malva cálido
    for (const p of cloud.puffs) {
      pxEllipse(ctx, cx + p.dx * sc, cy + (p.dy + 3) * sc, p.rx * sc, p.ry * sc * 0.85, '#8f6080');
    }
    // 2) Cuerpo principal rosa coral cálido
    for (const p of cloud.puffs) {
      pxEllipse(ctx, cx + p.dx * sc, cy + (p.dy + 1) * sc, p.rx * sc * 0.96, p.ry * sc * 0.9, '#df8f84');
    }
    // 3) Volumen soleado melocotón
    for (const p of cloud.puffs) {
      pxEllipse(ctx, cx + (p.dx + 1) * sc, cy + (p.dy - 1) * sc, p.rx * sc * 0.85, p.ry * sc * 0.78, '#f5ba8c');
    }
    // 4) Borde superior iluminado por el sol en crema dorada
    for (const p of cloud.puffs) {
      pxEllipse(ctx, cx + (p.dx + 2) * sc, cy + (p.dy - 2.5) * sc, p.rx * sc * 0.68, p.ry * sc * 0.52, '#ffefc8');
    }
  }
}

/**
 * Aves pixel art de 3-5 px planeando frente al sol.
 */
export function drawBirds(
  ctx: CanvasRenderingContext2D,
  birds: readonly Bird[],
  parallaxX = 0
): void {
  for (const bird of birds) {
    const bx = Math.round(bird.x + parallaxX * 0.25);
    const by = Math.round(bird.y);
    const wingUp = Math.sin(bird.wingPhase) > 0;
    ctx.fillStyle = '#4a3548';
    pxRect(ctx, bx, by, 2, 1);
    if (wingUp) {
      pxRect(ctx, bx - 2, by - 1, 2, 1);
      pxRect(ctx, bx + 2, by - 1, 2, 1);
    } else {
      pxRect(ctx, bx - 2, by + 1, 2, 1);
      pxRect(ctx, bx + 2, by + 1, 2, 1);
    }
  }
}

/**
 * Rayos diagonales muy suaves bañando la ladera derecha en luz dorada pixelada.
 */
export function drawSunbeams(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX = 0
): void {
  const shimmer = 0.055 + Math.sin(elapsed * 0.75) * 0.015;
  ctx.fillStyle = `rgba(255, 238, 190, ${shimmer.toFixed(3)})`;
  const baseX = Math.round(326 + parallaxX * 0.2);
  for (let y = 78; y < 236; y += 2) {
    const shift = Math.round((y - 78) * 0.52);
    ctx.fillRect(baseX - shift - 18, y, 42, 2);
    ctx.fillRect(baseX - shift + 46, y, 28, 2);
  }
}
