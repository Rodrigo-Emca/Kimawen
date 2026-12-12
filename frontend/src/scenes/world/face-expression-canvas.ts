import type { CharacterFaceRig } from '../../core/characters';
import type { ActiveIdleEmoteKind } from '../../core/world';

export const EXPRESSION_CELL_SIZE = 192;
export const EXPRESSION_ATLAS_COLS = 3; // 0: sleep, 1: whistle, 2: play
export const EXPRESSION_ATLAS_ROWS = 2; // 0: front, 1: side
const PIXEL_UNIT = 3;

export const DEFAULT_CHARACTER_FACE_RIG: CharacterFaceRig = {
  front: {
    eyeLeftX: 81,
    eyeRightX: 111,
    eyeY: 72,
    eyeWidth: 12,
    eyeHeight: 12,
    mouthX: 96,
    mouthY: 86,
  },
  side: {
    eyeX: 114,
    eyeY: 72,
    eyeWidth: 12,
    eyeHeight: 12,
    mouthX: 125,
    mouthY: 84,
  },
};

export const EXPRESSION_COL_INDEX: Readonly<Record<ActiveIdleEmoteKind, number>> = {
  sleep: 0,
  whistle: 1,
  play: 2,
};

interface SampledRgb {
  css: string;
  isDark: boolean;
}

function sampleRingColor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number
): SampledRgb {
  const probes: Array<[number, number]> = [
    [cx - halfW - 3, cy],
    [cx + halfW + 3, cy],
    [cx, cy - halfH - 3],
    [cx, cy + halfH + 3],
    [cx - halfW - 2, cy - halfH - 2],
    [cx + halfW + 2, cy - halfH - 2],
    [cx - halfW - 2, cy + halfH + 2],
    [cx + halfW + 2, cy + halfH + 2],
  ];

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  for (const [px, py] of probes) {
    const sx = Math.max(0, Math.min(EXPRESSION_CELL_SIZE - 1, Math.round(px)));
    const sy = Math.max(0, Math.min(EXPRESSION_CELL_SIZE - 1, Math.round(py)));
    const data = ctx.getImageData(sx, sy, 1, 1).data;
    if (data[3] > 200) {
      rs.push(data[0]);
      gs.push(data[1]);
      bs.push(data[2]);
    }
  }

  if (rs.length === 0) {
    return { css: 'rgb(214,132,78)', isDark: false };
  }

  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  const r = rs[mid];
  const g = gs[mid];
  const b = bs[mid];
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return {
    css: `rgb(${r},${g},${b})`,
    isDark: lum < 0.36,
  };
}

function drawPixelBlocks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  blocks: ReadonlyArray<readonly [number, number]>,
  color: string,
  unit = PIXEL_UNIT
): void {
  ctx.fillStyle = color;
  const half = Math.floor(unit / 2);
  for (const [bx, by] of blocks) {
    const x = Math.round(cx + bx * unit - half);
    const y = Math.round(cy + by * unit - half);
    ctx.fillRect(x, y, unit, unit);
  }
}

function coverOvalArea(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  fillCss: string
): void {
  const hw = Math.ceil(width / 2) + 1;
  const hh = Math.ceil(height / 2) + 1;
  ctx.fillStyle = fillCss;
  ctx.fillRect(Math.round(cx - hw + 2), Math.round(cy - hh), hw * 2 - 4, hh * 2);
  ctx.fillRect(Math.round(cx - hw), Math.round(cy - hh + 2), hw * 2, hh * 2 - 4);
}

function drawEyeExpression(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  eyeW: number,
  eyeH: number,
  kind: ActiveIdleEmoteKind,
  side: 'left' | 'right' | 'profile'
): void {
  const surround = sampleRingColor(ctx, cx, cy, eyeW / 2, eyeH / 2);
  coverOvalArea(ctx, cx, cy, eyeW, eyeH, surround.css);

  const strokeColor = surround.isDark ? '#f3dfc0' : '#2b1e1b';
  const accentShadow = surround.isDark ? '#2b1e1b' : null;
  const unit = eyeW >= 14 ? 3 : 2;

  let blocks: ReadonlyArray<readonly [number, number]>;
  if (kind === 'sleep') {
    blocks = [
      [-2, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
      [2, 0],
    ];
  } else if (kind === 'whistle') {
    blocks = [
      [-2, 1],
      [-1, 0],
      [0, 0],
      [1, 0],
      [2, 1],
    ];
  } else if (side === 'left') {
    blocks = [
      [-1, -1],
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 1],
    ];
  } else {
    blocks = [
      [1, -1],
      [0, -1],
      [-1, 0],
      [0, 1],
      [1, 1],
    ];
  }

  if (accentShadow) {
    drawPixelBlocks(ctx, cx, cy + unit, blocks, accentShadow, unit);
  }
  drawPixelBlocks(ctx, cx, cy, blocks, strokeColor, unit);
}

function drawCheekBlush(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(232, 118, 98, 0.38)';
  ctx.fillRect(Math.round(x - 4), Math.round(y - 2), 8, 4);
}

function drawWhistleMouth(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  isBeak: boolean
): void {
  if (!isBeak) {
    const surround = sampleRingColor(ctx, mx, my, 6, 4);
    coverOvalArea(ctx, mx, my, 12, 6, surround.css);
  }

  const cy = isBeak ? my + 2 : my;
  const ring: ReadonlyArray<readonly [number, number]> = [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
  ];
  drawPixelBlocks(ctx, mx, cy, ring, '#2b1e1b', 2);
  drawPixelBlocks(ctx, mx, cy, [[0, 0]], '#e0856d', 2);
}

function drawFrontExpressionCell(
  ctx: CanvasRenderingContext2D,
  kind: ActiveIdleEmoteKind,
  rig: CharacterFaceRig['front']
): void {
  drawEyeExpression(ctx, rig.eyeLeftX, rig.eyeY, rig.eyeWidth, rig.eyeHeight, kind, 'left');
  drawEyeExpression(ctx, rig.eyeRightX, rig.eyeY, rig.eyeWidth, rig.eyeHeight, kind, 'right');

  if (kind === 'whistle') {
    drawWhistleMouth(ctx, rig.mouthX, rig.mouthY, Boolean(rig.isBeak));
    drawCheekBlush(ctx, rig.eyeLeftX - 5, rig.eyeY + 10);
    drawCheekBlush(ctx, rig.eyeRightX + 5, rig.eyeY + 10);
  } else if (kind === 'play') {
    drawCheekBlush(ctx, rig.eyeLeftX - 5, rig.eyeY + 10);
    drawCheekBlush(ctx, rig.eyeRightX + 5, rig.eyeY + 10);
  }
}

function drawSideExpressionCell(
  ctx: CanvasRenderingContext2D,
  kind: ActiveIdleEmoteKind,
  rig: CharacterFaceRig['side']
): void {
  drawEyeExpression(ctx, rig.eyeX, rig.eyeY, rig.eyeWidth, rig.eyeHeight, kind, 'profile');

  if (kind === 'whistle') {
    drawWhistleMouth(ctx, rig.mouthX, rig.mouthY, Boolean(rig.isBeak));
    drawCheekBlush(ctx, rig.eyeX - 3, rig.eyeY + 9);
  } else if (kind === 'play') {
    drawCheekBlush(ctx, rig.eyeX - 3, rig.eyeY + 9);
  }
}

/**
 * Construye un Canvas 2D `3×2` (`576×384`) con las expresiones faciales Soft Pixel Art
 * (sin depender de Three.js, reutilizable tanto en el mundo 3D como en el Editor 2D):
 * - Fila 0: Frente (`sleep` | `whistle` | `play`)
 * - Fila 1: Perfil derecho (`sleep` | `whistle` | `play`)
 */
export function buildCharacterExpressionCanvas(
  sourceImage: HTMLImageElement,
  faceRig: CharacterFaceRig = DEFAULT_CHARACTER_FACE_RIG
): HTMLCanvasElement | null {
  if (!sourceImage.naturalWidth || !sourceImage.naturalHeight) {
    return null;
  }

  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = EXPRESSION_CELL_SIZE * EXPRESSION_ATLAS_COLS;
  atlasCanvas.height = EXPRESSION_CELL_SIZE * EXPRESSION_ATLAS_ROWS;
  const atlasCtx = atlasCanvas.getContext('2d');
  if (!atlasCtx) return null;

  const cellCanvas = document.createElement('canvas');
  cellCanvas.width = EXPRESSION_CELL_SIZE;
  cellCanvas.height = EXPRESSION_CELL_SIZE;
  const cellCtx = cellCanvas.getContext('2d', { willReadFrequently: true });
  if (!cellCtx) return null;

  const srcCellW = sourceImage.naturalWidth / 3;
  const srcCellH = sourceImage.naturalHeight / 3;
  const kinds: readonly ActiveIdleEmoteKind[] = ['sleep', 'whistle', 'play'];

  for (let col = 0; col < kinds.length; col += 1) {
    const kind = kinds[col];

    cellCtx.clearRect(0, 0, EXPRESSION_CELL_SIZE, EXPRESSION_CELL_SIZE);
    cellCtx.imageSmoothingEnabled = false;
    cellCtx.drawImage(
      sourceImage,
      0,
      0,
      srcCellW,
      srcCellH,
      0,
      0,
      EXPRESSION_CELL_SIZE,
      EXPRESSION_CELL_SIZE
    );
    drawFrontExpressionCell(cellCtx, kind, faceRig.front);
    atlasCtx.drawImage(cellCanvas, col * EXPRESSION_CELL_SIZE, 0);

    cellCtx.clearRect(0, 0, EXPRESSION_CELL_SIZE, EXPRESSION_CELL_SIZE);
    cellCtx.imageSmoothingEnabled = false;
    cellCtx.drawImage(
      sourceImage,
      0,
      srcCellH,
      srcCellW,
      srcCellH,
      0,
      0,
      EXPRESSION_CELL_SIZE,
      EXPRESSION_CELL_SIZE
    );
    drawSideExpressionCell(cellCtx, kind, faceRig.side);
    atlasCtx.drawImage(cellCanvas, col * EXPRESSION_CELL_SIZE, EXPRESSION_CELL_SIZE);
  }

  return atlasCanvas;
}
