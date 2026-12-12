import { pxEllipse, pxRect, SCENE_HEIGHT, SCENE_WIDTH } from './constants';

interface MountainPeak {
  readonly x: number;
  readonly topY: number;
  readonly halfBase: number;
  readonly ridgeShift: number;
  readonly shoulderDx?: number;
  readonly shoulderDy?: number;
}

/**
 * Dibuja una montaña alpina pixel art escaneada fila por fila (1px):
 * perfil rocoso asimétrico con hombro secundario, ladera izquierda en sombra
 * violeta-índigo y ladera derecha bañada en rosa-dorado.
 */
function drawPixelMountain(
  ctx: CanvasRenderingContext2D,
  peak: MountainPeak,
  baseY: number,
  shadowColor: string,
  litColor: string,
  highlightColor: string,
  ox: number
): void {
  const height = Math.max(1, baseY - peak.topY);
  for (let row = 0; row <= height; row += 1) {
    const t = row / height;
    const y = peak.topY + row;
    const jagL = Math.round(Math.sin(row * 0.45 + peak.x) * 2.2);
    const jagR = Math.round(Math.cos(row * 0.38 + peak.x * 0.7) * 2.2);
    // Hombro rocoso orgánico para evitar triángulos demasiado geométricos
    const shoulder =
      peak.shoulderDx && peak.shoulderDy && row > peak.shoulderDy
        ? Math.round(((row - peak.shoulderDy) / Math.max(1, height - peak.shoulderDy)) * peak.shoulderDx)
        : 0;
    const leftX = Math.round(peak.x + ox - peak.halfBase * Math.pow(t, 0.92) + jagL + Math.min(0, shoulder));
    const rightX = Math.round(peak.x + ox + peak.halfBase * Math.pow(t, 0.96) + jagR + Math.max(0, shoulder));
    const ridgeX = Math.round(
      peak.x + ox + Math.sin(t * Math.PI * 1.7 + peak.x * 0.05) * peak.ridgeShift + t * 7
    );

    if (ridgeX > leftX) {
      ctx.fillStyle = shadowColor;
      ctx.fillRect(leftX, y, ridgeX - leftX, 1);
    }
    if (rightX > ridgeX) {
      ctx.fillStyle = litColor;
      ctx.fillRect(ridgeX, y, rightX - ridgeX, 1);
      const rimW = Math.max(1, Math.min(5, Math.round((rightX - ridgeX) * 0.24)));
      ctx.fillStyle = highlightColor;
      ctx.fillRect(rightX - rimW, y, rimW, 1);
    }
  }
}

/**
 * Cordillera lejana de montañas pixeladas bañadas en rosa dorado + dos crestas
 * de colinas arboladas con siluetas de pinos 1px.
 */
export function drawMountainsAndMist(ctx: CanvasRenderingContext2D, parallaxX = 0): void {
  const oxFar = Math.round(parallaxX * 0.14);
  const oxMid = Math.round(parallaxX * 0.26);
  const oxWood = Math.round(parallaxX * 0.36);

  // 1) Cordillera lejana asimétrica con picos principales y contrafuertes
  const farPeaks: readonly MountainPeak[] = [
    { x: 34, topY: 96, halfBase: 74, ridgeShift: -4, shoulderDx: -14, shoulderDy: 24 },
    { x: 138, topY: 68, halfBase: 98, ridgeShift: 6, shoulderDx: 18, shoulderDy: 28 },
    { x: 224, topY: 98, halfBase: 70, ridgeShift: -3 },
    { x: 294, topY: 88, halfBase: 82, ridgeShift: 4, shoulderDx: -12, shoulderDy: 26 },
    { x: 388, topY: 72, halfBase: 102, ridgeShift: 6, shoulderDx: 14, shoulderDy: 22 },
    { x: 468, topY: 94, halfBase: 76, ridgeShift: -4 },
  ];
  for (const p of farPeaks) {
    drawPixelMountain(ctx, p, 166, '#56557e', '#b67988', '#f0b696', oxFar);
  }

  // Niebla rosa-dorada translúcida suavizando la base de las montañas (sin puntos duros)
  pxRect(ctx, 0, 134, SCENE_WIDTH, 10, 'rgba(244, 194, 158, 0.16)');
  pxRect(ctx, 0, 144, SCENE_WIDTH, 12, 'rgba(248, 206, 166, 0.24)');

  // 2) Colinas intermedias con silueta continua de bosque de pinos pixelados (plano lejano)
  for (let x = 0; x < SCENE_WIDTH; x += 1) {
    const wx = x - oxMid;
    const ridgeY = Math.round(
      147 + Math.sin(wx * 0.017) * 9 + Math.cos(wx * 0.039 + 1.2) * 5
    );
    const pineH =
      ((Math.abs(wx) * 13) % 7 === 0 ? 5 : 0) + ((Math.abs(wx) * 5) % 4 === 0 ? 3 : 0);
    const top = ridgeY - pineH;
    ctx.fillStyle = '#4f6272';
    ctx.fillRect(x, top, 1, 185 - top);
    if (pineH >= 4) {
      ctx.fillStyle = '#8b7b86';
      ctx.fillRect(x, top, 1, 2);
    }
  }

  // 3) Segunda cadena de colinas boscosas verde-pino oscuro
  for (let x = 0; x < SCENE_WIDTH; x += 1) {
    const wx = x - oxWood;
    const ridgeY = Math.round(
      160 + Math.sin(wx * 0.014 + 2.1) * 10 + Math.cos(wx * 0.031) * 5
    );
    const mod = ((wx % 9) + 9) % 9;
    const pineTip = mod === 4 ? 6 : mod === 3 || mod === 5 ? 4 : mod === 2 || mod === 6 ? 2 : 0;
    const top = ridgeY - pineTip;
    ctx.fillStyle = '#36544c';
    ctx.fillRect(x, top, 1, 200 - top);
    if (pineTip >= 4) {
      ctx.fillStyle = '#537357';
      ctx.fillRect(x, top, 1, 2);
    }
  }
}

/**
 * Colinas y praderas soleadas del valle siguiendo el contorno real de la ladera + huerta arada.
 */
export function drawValleyHills(ctx: CanvasRenderingContext2D, parallaxX = 0): void {
  const ox = Math.round(parallaxX * 0.65);

  for (let x = 0; x < SCENE_WIDTH; x += 1) {
    const wx = x - ox;
    const topY = Math.round(
      178 +
        Math.sin(wx * 0.013 + 0.5) * 7 -
        (wx > 270 ? Math.min(10, (wx - 270) * 0.065) : 0)
    );
    // Dithering 1px que acompaña el relieve de la colina en lugar de líneas rectas
    const d1 = (x & 1) === 0 ? 1 : 0;
    const d2 = ((x + 1) & 1) === 0 ? 1 : 0;

    ctx.fillStyle = '#a4b558';
    ctx.fillRect(x, topY, 1, 8 + d1);
    ctx.fillStyle = '#7e9949';
    ctx.fillRect(x, topY + 8 + d1, 1, 24 + d2);
    ctx.fillStyle = '#5d7c3f';
    ctx.fillRect(x, topY + 32 + d1 + d2, 1, 30);
    ctx.fillStyle = '#405d34';
    ctx.fillRect(x, topY + 62 + d1 + d2, 1, SCENE_HEIGHT - (topY + 62 + d1 + d2));
  }

  // Pequeños parches de pasto dorado iluminado
  const patches: Array<[number, number, number, number]> = [
    [54, 198, 16, 3],
    [296, 202, 22, 4],
    [354, 214, 18, 3],
    [438, 226, 20, 4],
    [304, 246, 26, 4],
  ];
  for (const [px, py, rx, ry] of patches) {
    pxEllipse(ctx, px + ox, py, rx, ry, 'rgba(182, 204, 102, 0.42)');
  }

  // Pequeña parcela de huerta arada junto a la cerca de la cabaña
  const gx = 320 + ox;
  const gy = 198;
  pxRect(ctx, gx, gy, 36, 13, '#4e3222');
  pxRect(ctx, gx + 1, gy + 1, 34, 11, '#6c462f');
  pxRect(ctx, gx + 3, gy + 3, 30, 2, '#86593c');
  pxRect(ctx, gx + 3, gy + 7, 30, 2, '#86593c');
  pxRect(ctx, gx + 3, gy + 10, 30, 1, '#583825');
}

/**
 * Lago tranquilo pixel art reflejando el atardecer rosa-dorado + arroyo de salida
 * dibujado en 2 pasadas (primero orilla arenosa continua, luego agua continua)
 * para evitar cortes, más sendero continuo desde la cabaña hasta el puente y el muelle.
 */
export function drawStreamAndPath(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX = 0
): void {
  const ox = Math.round(parallaxX * 0.65);

  const lakeTop = 198;
  const lakeBottom = 236;

  // PASADA 1: Orilla arenosa continua (lago + arroyo)
  for (let y = lakeTop; y <= lakeBottom; y += 1) {
    const t = (y - lakeTop) / (lakeBottom - lakeTop);
    const bulge = Math.sin(t * Math.PI);
    const left = Math.round(48 + ox + (1 - bulge) * 34);
    const right = Math.round(218 + ox - (1 - bulge) * 26);
    pxRect(ctx, left - 4, y, right - left + 8, 1, '#c8a67a');
  }
  for (let y = 226; y < SCENE_HEIGHT; y += 1) {
    const t = (y - 226) / (SCENE_HEIGHT - 226);
    const cx = Math.round(186 + ox + t * 54);
    const halfW = Math.round(13 + t * 14);
    pxRect(ctx, cx - halfW - 3, y, (halfW + 3) * 2, 1, '#c8a67a');
  }

  // PASADA 2: Agua continua del lago + arroyo (cero píxeles de arena dentro del agua)
  for (let y = lakeTop; y <= lakeBottom; y += 1) {
    const t = (y - lakeTop) / (lakeBottom - lakeTop);
    const bulge = Math.sin(t * Math.PI);
    const left = Math.round(48 + ox + (1 - bulge) * 34);
    const right = Math.round(218 + ox - (1 - bulge) * 26);

    if (y === lakeTop || y === lakeTop + 1) {
      pxRect(ctx, left, y, right - left, 1, '#315462');
      continue;
    }

    const waterColor =
      t < 0.26 ? '#467485' : t < 0.56 ? '#538292' : t < 0.82 ? '#457282' : '#375d6e';
    pxRect(ctx, left, y, right - left, 1, waterColor);

    // Reflejos orgánicos horizontales del cielo rosa-dorado (suaves y repartidos, sin rombo)
    if (y % 3 === 0) {
      const shimmer = Math.round(Math.sin(elapsed * 1.45 + y * 0.55) * 3);
      const w1 = Math.max(8, Math.round((right - left) * (0.14 + (y % 5) * 0.03)));
      const x1 = Math.round(left + (right - left) * 0.24 + shimmer);
      pxRect(ctx, x1, y, w1, 1, t < 0.45 ? '#d99a8a' : '#f2c490');

      const w2 = Math.max(10, Math.round((right - left) * (0.18 + ((y + 2) % 4) * 0.03)));
      const x2 = Math.round(left + (right - left) * 0.56 - shimmer);
      if (x2 + w2 < right - 4) {
        pxRect(ctx, x2, y, w2, 1, t < 0.35 ? '#eab192' : '#fce1ab');
      }
    }
  }

  for (let y = 226; y < SCENE_HEIGHT; y += 1) {
    const t = (y - 226) / (SCENE_HEIGHT - 226);
    const cx = Math.round(186 + ox + t * 54);
    const halfW = Math.round(13 + t * 14);
    pxRect(ctx, cx - halfW, y, halfW * 2, 1, t < 0.45 ? '#487686' : '#3a6474');
    if (y % 4 === 0) {
      const glintX = cx - Math.round(halfW * 0.45) + Math.round(Math.sin(elapsed * 2 + y) * 2);
      pxRect(ctx, glintX, y, Math.max(5, Math.round(halfW * 0.65)), 1, '#f5d298');
    }
  }

  // 3) Sendero continuo pixel art (sin ningún tramo flotante):
  const drawPixelPathSegment = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    halfH: number
  ): void => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i += 1) {
      const t = steps === 0 ? 0 : i / steps;
      const x = Math.round(x0 + (x1 - x0) * t + ox);
      const y = Math.round(y0 + (y1 - y0) * t);
      pxRect(ctx, x - 1, y - halfH - 1, 3, (halfH + 1) * 2, '#8b5f3d');
      pxRect(ctx, x - 1, y - halfH, 3, halfH * 2, '#c59260');
      pxRect(ctx, x, y - Math.max(1, halfH - 2), 2, Math.max(2, (halfH - 2) * 2), '#ddb07e');
    }
  };

  drawPixelPathSegment(396, 199, 366, 214, 5);
  drawPixelPathSegment(366, 214, 306, 232, 6);
  drawPixelPathSegment(306, 232, 236, 245, 6);

  drawPixelPathSegment(184, 245, 132, 246, 5);
  drawPixelPathSegment(132, 246, 82, 236, 5);
  drawPixelPathSegment(82, 236, 56, 222, 4);
}
