import { pxCircle, pxEllipse, pxRect } from './constants';

const SEPIA = '#2b1e1b';

interface PineSpec {
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly width: number;
  readonly sunlit?: boolean;
  readonly phase: number;
}

interface OakSpec {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly autumn?: boolean;
  readonly phase: number;
}

/**
 * Pino pixel art escalonado en 4 pisos con copa iluminada por el atardecer
 * y ligero vaivén pixelado (1 px) en la brisa.
 */
function drawPixelPine(
  ctx: CanvasRenderingContext2D,
  spec: PineSpec,
  elapsed: number,
  ox: number
): void {
  const bx = Math.round(spec.x + ox);
  const by = Math.round(spec.y);
  const swayTop = Math.round(Math.sin(elapsed * 1.45 + spec.phase) * 1.2);

  // Sombra suave en el suelo
  pxEllipse(ctx, bx, by + 1, spec.width * 0.48, 3, 'rgba(30, 22, 20, 0.34)');

  // Tronco pixelado
  const trunkW = Math.max(3, Math.round(spec.width * 0.18));
  const trunkH = Math.max(6, Math.round(spec.height * 0.22));
  pxRect(ctx, bx - Math.floor(trunkW / 2) - 1, by - trunkH, trunkW + 2, trunkH + 1, SEPIA);
  pxRect(ctx, bx - Math.floor(trunkW / 2), by - trunkH, trunkW, trunkH, '#5c3928');
  pxRect(ctx, bx, by - trunkH, Math.max(1, Math.floor(trunkW / 2)), trunkH, '#7d5036');

  const darkCol = spec.sunlit ? '#3e5c36' : '#264234';
  const midCol = spec.sunlit ? '#66843d' : '#3a6244';
  const litCol = spec.sunlit ? '#b9b553' : '#658a4c';
  const rimCol = spec.sunlit ? '#f2cc70' : '#9eb35b';

  const canopyH = spec.height - Math.round(trunkH * 0.55);
  const tiers = 4;

  for (let tier = 0; tier < tiers; tier += 1) {
    const t0 = tier / tiers;
    const tierTopY = by - spec.height + Math.round(t0 * canopyH * 0.72);
    const tierH = Math.round(canopyH * 0.38);
    const tierMaxHalf = Math.round((spec.width * 0.5) * (0.38 + t0 * 0.65));
    const tierSway = Math.round(swayTop * (1 - t0 * 0.7));

    for (let row = 0; row < tierH; row += 1) {
      const rt = row / Math.max(1, tierH - 1);
      const half = Math.max(1, Math.round(rt * tierMaxHalf));
      const y = tierTopY + row;
      const cx = bx + tierSway;

      // Contorno oscuro 1px lateral
      pxRect(ctx, cx - half - 1, y, half * 2 + 2, 1, SEPIA);
      // Sombra izquierda
      pxRect(ctx, cx - half, y, half * 2, 1, darkCol);
      // Tono medio desplazado hacia la luz
      const midW = Math.max(1, Math.round(half * 1.35));
      pxRect(ctx, cx - Math.round(half * 0.35), y, midW, 1, midCol);
      // Luz dorada en el costado derecho (hacia el sol)
      if (half >= 3) {
        const litW = Math.max(1, Math.round(half * 0.65));
        pxRect(ctx, cx + half - litW, y, litW, 1, litCol);
      }
      if (row < tierH - 2 && half >= 4) {
        pxRect(ctx, cx + half - 2, y, 2, 1, rimCol);
      }
    }
  }
}

/**
 * Roble pixel art frondoso por cúmulos circulares (variante otoño dorado o pradera verde),
 * con contorno sepia cálido y luz solar dorada en la copa.
 */
function drawPixelOak(
  ctx: CanvasRenderingContext2D,
  spec: OakSpec,
  elapsed: number,
  ox: number
): void {
  const bx = Math.round(spec.x + ox);
  const by = Math.round(spec.y);
  const s = spec.scale;
  const sway = Math.round(Math.sin(elapsed * 1.3 + spec.phase) * 1.15);

  // Sombra de contacto
  pxEllipse(ctx, bx, by + 1, 18 * s, 4 * s, 'rgba(30, 22, 20, 0.34)');

  // Tronco robusto pixelado con raíz
  const tw = Math.max(5, Math.round(7 * s));
  const th = Math.max(12, Math.round(18 * s));
  pxRect(ctx, bx - Math.floor(tw / 2) - 1, by - th, tw + 2, th + 1, SEPIA);
  pxRect(ctx, bx - Math.floor(tw / 2) - 3, by - 3, tw + 6, 4, SEPIA);
  pxRect(ctx, bx - Math.floor(tw / 2), by - th, tw, th, '#5c3928');
  pxRect(ctx, bx - Math.floor(tw / 2) - 2, by - 2, tw + 4, 2, '#5c3928');
  pxRect(ctx, bx, by - th, Math.max(2, Math.floor(tw / 2)), th - 1, '#845539');

  const darkCol = spec.autumn ? '#823f2a' : '#315233';
  const midCol = spec.autumn ? '#c46f38' : '#537a3d';
  const litCol = spec.autumn ? '#e8a44d' : '#85a64a';
  const rimCol = spec.autumn ? '#fce08b' : '#c6d164';

  const cy = by - th - Math.round(12 * s);
  const clusters: ReadonlyArray<[number, number, number]> = [
    [-11, 4, 10],
    [11, 3, 10],
    [-6, -6, 11],
    [7, -7, 11],
    [0, 1, 12],
    [0, -11, 9],
  ];

  // 1) Silueta sepia exterior
  for (const [dx, dy, r] of clusters) {
    pxCircle(ctx, bx + sway + dx * s, cy + dy * s, r * s + 1.2, SEPIA);
  }
  // 2) Base oscura del follaje
  for (const [dx, dy, r] of clusters) {
    pxCircle(ctx, bx + sway + dx * s, cy + dy * s, r * s, darkCol);
  }
  // 3) Volumen medio ligeramente desplazado hacia arriba-derecha
  for (const [dx, dy, r] of clusters) {
    pxCircle(ctx, bx + sway + (dx + 1.2) * s, cy + (dy - 1.4) * s, r * 0.82 * s, midCol);
  }
  // 4) Cúmulos iluminados por el sol
  const litClusters: ReadonlyArray<[number, number, number]> = [
    [-5, -7, 6.5],
    [7, -8, 7.5],
    [1, -12, 6.5],
    [11, 1, 6],
    [1, -1, 6],
  ];
  for (const [dx, dy, r] of litClusters) {
    pxCircle(ctx, bx + sway + dx * s, cy + dy * s, r * s, litCol);
  }
  // 5) Destellos dorados en las crestas superiores
  for (const [dx, dy, r] of [
    [1, -14, 4.2],
    [9, -10, 4.5],
    [-4, -9, 3.6],
  ] as const) {
    pxCircle(ctx, bx + sway + dx * s, cy + dy * s, r * s, rimCol);
  }
}

/** Arbusto pixel art esponjoso opcionalmente con florcitas o bayas. */
function drawPixelBush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  accent: 'none' | 'flowers' | 'berries',
  elapsed: number,
  phase: number,
  ox: number
): void {
  const bx = Math.round(x + ox);
  const by = Math.round(y);
  const sway = Math.round(Math.sin(elapsed * 1.6 + phase) * 0.7);

  pxEllipse(ctx, bx, by + 1, r + 3, 3, 'rgba(30, 22, 20, 0.3)');

  const puffs: ReadonlyArray<[number, number, number]> = [
    [-r * 0.65, -r * 0.35, r * 0.68],
    [r * 0.65, -r * 0.35, r * 0.68],
    [0, -r * 0.7, r * 0.82],
  ];
  for (const [dx, dy, pr] of puffs) pxCircle(ctx, bx + sway + dx, by + dy, pr + 1, SEPIA);
  for (const [dx, dy, pr] of puffs) pxCircle(ctx, bx + sway + dx, by + dy, pr, '#335334');
  for (const [dx, dy, pr] of puffs) pxCircle(ctx, bx + sway + dx + 1, by + dy - 1, pr * 0.78, '#588040');
  pxCircle(ctx, bx + sway + 1, by - r * 0.85, r * 0.45, '#89a84d');

  if (accent !== 'none') {
    const col = accent === 'flowers' ? '#ffe694' : '#d95b4c';
    const spots: ReadonlyArray<[number, number]> = [
      [-r * 0.55, -r * 0.4],
      [0, -r * 0.75],
      [r * 0.5, -r * 0.35],
      [-r * 0.15, -r * 0.25],
    ];
    for (const [dx, dy] of spots) {
      pxRect(ctx, bx + sway + dx, by + dy, 2, 2, col);
    }
  }
}

/** Juncos pixel art meciéndose a la orilla del lago. */
function drawPixelReeds(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  elapsed: number,
  phase: number,
  ox: number
): void {
  const bx = Math.round(x + ox);
  const by = Math.round(y);
  const sway = Math.round(Math.sin(elapsed * 2.1 + phase) * 1.2);
  const stalks = [-4, -1, 2, 5];
  for (let i = 0; i < stalks.length; i += 1) {
    const sx = bx + stalks[i];
    const h = 8 + (i % 2) * 3;
    pxRect(ctx, sx, by - Math.floor(h / 2), 1, Math.floor(h / 2), '#3e6238');
    pxRect(ctx, sx + sway, by - h, 1, Math.ceil(h / 2), '#5c8243');
    if (i === 1 || i === 3) {
      pxRect(ctx, sx + sway - 1, by - h - 2, 2, 3, '#6e452e');
    }
  }
}

/** Roca pixel art con musgo. */
function drawPixelRock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, ox: number): void {
  const bx = Math.round(x + ox);
  const by = Math.round(y);
  pxEllipse(ctx, bx, by + 1, w * 0.65, 2.5, 'rgba(30, 22, 20, 0.3)');
  pxEllipse(ctx, bx, by - 3, w * 0.55 + 1, 5, SEPIA);
  pxEllipse(ctx, bx, by - 3, w * 0.55, 4, '#6d6963');
  pxEllipse(ctx, bx + 1, by - 4, w * 0.42, 3, '#979186');
  pxRect(ctx, bx - Math.floor(w * 0.3), by - 6, Math.max(3, Math.floor(w * 0.45)), 2, '#799949');
}

const BACK_PINES: readonly PineSpec[] = [
  { x: 18, y: 188, height: 54, width: 28, phase: 0.2 },
  { x: 46, y: 186, height: 46, width: 24, sunlit: true, phase: 1.1 },
  { x: 108, y: 180, height: 44, width: 22, sunlit: true, phase: 2.0 },
  { x: 142, y: 176, height: 34, width: 18, phase: 0.7 },
  { x: 324, y: 178, height: 42, width: 22, sunlit: true, phase: 1.8 },
  { x: 356, y: 174, height: 48, width: 24, phase: 0.5 },
  { x: 454, y: 194, height: 58, width: 30, phase: 1.4 },
  { x: 472, y: 204, height: 50, width: 26, sunlit: true, phase: 2.5 },
];

const BACK_OAKS: readonly OakSpec[] = [
  { x: 76, y: 190, scale: 1.08, autumn: true, phase: 0.6 },
  { x: 294, y: 182, scale: 0.88, autumn: false, phase: 1.7 },
  { x: 432, y: 194, scale: 1.12, autumn: true, phase: 0.3 },
];

export function drawBackPixelForest(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX: number
): void {
  const ox = parallaxX * 0.5;
  for (const pine of BACK_PINES) drawPixelPine(ctx, pine, elapsed, ox);
  for (const oak of BACK_OAKS) drawPixelOak(ctx, oak, elapsed, ox);
}

export function drawLakePixelFoliage(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX: number
): void {
  const ox = parallaxX * 0.65;

  // Nenúfares flotando suavemente en el lago
  const pads: ReadonlyArray<[number, number, number]> = [
    [138, 214, 0.3],
    [156, 222, 1.9],
    [122, 226, 2.8],
  ];
  for (const [px, py, ph] of pads) {
    const bob = Math.round(Math.sin(elapsed * 1.6 + ph) * 0.8);
    pxEllipse(ctx, px + ox, py + bob, 5, 2, '#3a6b3e');
    pxEllipse(ctx, px + ox, py + bob - 1, 4, 1.5, '#689c4c');
    if (ph < 1) pxRect(ctx, px + ox, py + bob - 2, 2, 2, '#ffefc0');
  }

  // Juncos en las orillas del lago y arroyo
  drawPixelReeds(ctx, 64, 206, elapsed, 0.4, ox);
  drawPixelReeds(ctx, 186, 214, elapsed, 1.7, ox);
  drawPixelReeds(ctx, 226, 232, elapsed, 2.5, ox);
}

export function drawMidPixelProps(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX: number
): void {
  const ox = parallaxX * 0.65;

  // Brotes verdes en la parcela de huerta junto a la cabaña
  const sproutXs = [325, 333, 341, 349];
  for (let i = 0; i < sproutXs.length; i += 1) {
    const sway = Math.round(Math.sin(elapsed * 2 + i) * 0.6);
    const sx = Math.round(sproutXs[i] + ox);
    pxRect(ctx, sx, 200, 2, 2, '#5c8c3e');
    pxRect(ctx, sx + sway - 1, 198, 4, 2, '#99c452');
    pxRect(ctx, sx + 1, 204, 2, 2, '#5c8c3e');
    pxRect(ctx, sx + sway, 202, 4, 2, '#99c452');
  }

  // Arbustos integrando la base de la cabaña y las orillas
  drawPixelBush(ctx, 360, 200, 8, 'none', elapsed, 0.4, ox);
  drawPixelBush(ctx, 434, 202, 10, 'flowers', elapsed, 1.4, ox);
  drawPixelBush(ctx, 44, 212, 10, 'berries', elapsed, 0.9, ox);
  drawPixelBush(ctx, 274, 210, 7, 'flowers', elapsed, 2.1, ox);

  // Rocas con musgo
  drawPixelRock(ctx, 448, 208, 12, ox);
  drawPixelRock(ctx, 24, 228, 14, ox);
  drawPixelRock(ctx, 258, 234, 10, ox);

  // Flores silvestres pixeladas junto al sendero
  const flowerSpots: ReadonlyArray<[number, number, string]> = [
    [292, 226, '#ffe58c'],
    [318, 218, '#fff2d2'],
    [346, 228, '#ec9882'],
    [134, 238, '#ffe58c'],
    [154, 240, '#fff2d2'],
  ];
  for (let i = 0; i < flowerSpots.length; i += 1) {
    const [fx, fy, col] = flowerSpots[i];
    const sway = Math.round(Math.sin(elapsed * 2.2 + i) * 0.7);
    pxRect(ctx, fx + ox, fy - 3, 1, 3, '#4c7538');
    pxRect(ctx, fx + ox + sway - 1, fy - 5, 2, 2, col);
  }
}

export function drawForegroundPixelFrame(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  parallaxX: number
): void {
  const ox = parallaxX * 1.05;
  // Roble en el extremo derecho y arbustos en las esquinas inferiores para profundidad
  drawPixelOak(ctx, { x: 468, y: 262, scale: 1.24, autumn: false, phase: 0.9 }, elapsed, ox);
  drawPixelBush(ctx, 428, 265, 13, 'flowers', elapsed, 1.2, ox);
  drawPixelBush(ctx, 26, 265, 13, 'berries', elapsed, 0.5, ox);
  drawPixelRock(ctx, 64, 266, 14, ox);
}
