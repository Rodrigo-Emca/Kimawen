import {
  CANOPY_BRIDGE_GEOM,
  CANOPY_HOUSE_PORCH,
  CANOPY_LADDER_GEOM,
  CANOPY_LOWER_PLATFORM,
  CANOPY_UPPER_PLATFORM,
  type CanopyPlatformGeom,
  type ScenePoint2D,
} from '../../core/interiors';

const INK = '#2b1e1b';
const WOOD_LIGHT = '#be8954';
const WOOD_MID = '#9f6a3e';
const WOOD_DARK = '#76492a';
const WOOD_DEEP = '#56341e';
const ROPE_LIGHT = '#e3cc99';
const ROPE_SHADOW = '#9e7c4c';

interface ValleyBackdropProp {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const VALLEY_BACKDROP_ASSETS = {
  grass: './assets/library/terrenos/terrain-grass-warm.png',
  dirt: './assets/library/terrenos/terrain-dirt-path.png',
  pineDeep: './assets/library/arboles/tree-pine-deep.png',
  pineSunlit: './assets/library/arboles/tree-pine-sunlit.png',
  oakMeadow: './assets/library/arboles/tree-oak-meadow.png',
  oakAutumn: './assets/library/arboles/tree-oak-autumn.png',
  chest: './assets/library/estructuras/struct-chest-wood-mossy.png',
  campfire: './assets/library/estructuras/prop-campfire.png',
  bushLush: './assets/library/plantas/plant-bush-lush.png',
  bushBerries: './assets/library/plantas/plant-bush-berries.png',
  rock: './assets/library/piedras-madera/res-rock-mossy.png',
} as const;

const VALLEY_BACKDROP_PROPS: readonly ValleyBackdropProp[] = [
  { url: VALLEY_BACKDROP_ASSETS.pineDeep, x: 46, y: 120, w: 195, h: 245 },
  { url: VALLEY_BACKDROP_ASSETS.oakMeadow, x: 168, y: 205, w: 225, h: 240 },
  { url: VALLEY_BACKDROP_ASSETS.pineSunlit, x: 1120, y: 115, w: 200, h: 250 },
  { url: VALLEY_BACKDROP_ASSETS.oakAutumn, x: 1190, y: 270, w: 215, h: 235 },
  { url: VALLEY_BACKDROP_ASSETS.pineSunlit, x: 70, y: 400, w: 205, h: 255 },
  { url: VALLEY_BACKDROP_ASSETS.oakMeadow, x: 18, y: 630, w: 210, h: 235 },
  { url: VALLEY_BACKDROP_ASSETS.pineDeep, x: 105, y: 740, w: 190, h: 240 },
  { url: VALLEY_BACKDROP_ASSETS.bushBerries, x: 175, y: 920, w: 86, h: 82 },
  { url: VALLEY_BACKDROP_ASSETS.chest, x: 64, y: 905, w: 124, h: 124 },
  { url: VALLEY_BACKDROP_ASSETS.rock, x: 24, y: 1015, w: 88, h: 84 },
  { url: VALLEY_BACKDROP_ASSETS.pineDeep, x: 1160, y: 525, w: 205, h: 255 },
  { url: VALLEY_BACKDROP_ASSETS.oakMeadow, x: 1185, y: 745, w: 215, h: 240 },
  { url: VALLEY_BACKDROP_ASSETS.bushLush, x: 1105, y: 955, w: 90, h: 86 },
  { url: VALLEY_BACKDROP_ASSETS.rock, x: 1195, y: 1040, w: 88, h: 84 },
  { url: VALLEY_BACKDROP_ASSETS.campfire, x: 644, y: 1128, w: 112, h: 112 },
];

function lerpPt(a: ScenePoint2D, b: ScenePoint2D, t: number): ScenePoint2D {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Calcula el desplazamiento lateral vivo de la escalera colgante a una altura `y` dada
 * (sujeto en los extremos superior e inferior, máximo balanceo en el centro al subir/bajar).
 */
export function computeLadderSwayX(
  y: number,
  elapsedSec: number,
  isClimbing: boolean,
  isMoving: boolean
): number {
  const minY = CANOPY_LADDER_GEOM.topLeft.y;
  const maxY = CANOPY_LADDER_GEOM.bottomRight.y;
  const t = Math.max(0, Math.min(1, (y - minY) / Math.max(1, maxY - minY)));
  const envelope = Math.sin(t * Math.PI);
  const breeze = Math.sin(elapsedSec * 1.9 + t * 1.4) * 1.4;
  if (!isClimbing) {
    return breeze * envelope;
  }
  const climbWave = isMoving
    ? Math.sin(elapsedSec * 8.2) * 5.2
    : Math.sin(elapsedSec * 3.0) * 2.0;
  return (breeze + climbWave) * envelope;
}

function drawPost(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  width = 10
): void {
  const hw = width * 0.5;
  ctx.fillStyle = INK;
  ctx.fillRect(Math.round(x - hw - 1.5), Math.round(y - height - 1.5), width + 3, height + 3);
  ctx.fillStyle = WOOD_MID;
  ctx.fillRect(Math.round(x - hw), Math.round(y - height), width, height);
  ctx.fillStyle = WOOD_LIGHT;
  ctx.fillRect(
    Math.round(x - hw),
    Math.round(y - height),
    Math.max(2, Math.floor(width * 0.38)),
    height
  );
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(Math.round(x + hw - 2.5), Math.round(y - height), 2.5, height);
  ctx.fillStyle = '#d39f68';
  ctx.fillRect(Math.round(x - hw), Math.round(y - height), width, 3);
}

function drawRailSegment(
  ctx: CanvasRenderingContext2D,
  a: ScenePoint2D,
  b: ScenePoint2D,
  postHeight: number,
  intermediatePosts: number
): void {
  const totalPosts = intermediatePosts + 2;
  for (let i = 0; i < totalPosts; i += 1) {
    const t = i / (totalPosts - 1);
    const p = lerpPt(a, b, t);
    drawPost(ctx, p.x, p.y, postHeight, i === 0 || i === totalPosts - 1 ? 11 : 8);
  }

  const drawBeam = (yOffset: number, thickness: number): void => {
    const ay = a.y - yOffset;
    const by = b.y - yOffset;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = thickness + 3.5;
    ctx.beginPath();
    ctx.moveTo(a.x, ay);
    ctx.lineTo(b.x, by);
    ctx.stroke();

    ctx.strokeStyle = WOOD_MID;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(a.x, ay);
    ctx.lineTo(b.x, by);
    ctx.stroke();

    ctx.strokeStyle = WOOD_LIGHT;
    ctx.lineWidth = Math.max(2, thickness * 0.42);
    ctx.beginPath();
    ctx.moveTo(a.x, ay - 1.5);
    ctx.lineTo(b.x, by - 1.5);
    ctx.stroke();
  };

  drawBeam(postHeight * 0.38, 5);
  drawBeam(postHeight * 0.84, 7.5);
}

/**
 * Ménsulas diagonales cortas de madera que apoyan el frente-izquierdo del porche directamente
 * sobre la rama gruesa derecha del árbol (sin patas verticales colgando en el aire).
 */
function drawPorchSupportStruts(ctx: CanvasRenderingContext2D, porch: CanopyPlatformGeom): void {
  const braces: [ScenePoint2D, ScenePoint2D][] = [
    [
      lerpPt(porch.left, porch.bottom, 0.14),
      { x: porch.left.x + 56, y: porch.left.y + 49 },
    ],
    [
      lerpPt(porch.left, porch.bottom, 0.52),
      { x: porch.left.x + 112, y: porch.left.y + 68 },
    ],
  ];
  for (const [topPt, branchPt] of braces) {
    const startY = topPt.y + 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(topPt.x, startY);
    ctx.lineTo(branchPt.x, branchPt.y);
    ctx.stroke();

    ctx.strokeStyle = WOOD_DEEP;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(topPt.x, startY);
    ctx.lineTo(branchPt.x, branchPt.y);
    ctx.stroke();

    ctx.strokeStyle = WOOD_DARK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(topPt.x + 1, startY - 1.5);
    ctx.lineTo(branchPt.x + 1, branchPt.y - 1.5);
    ctx.stroke();
  }
}

function drawIsoWoodenDeck(
  ctx: CanvasRenderingContext2D,
  geom: CanopyPlatformGeom,
  plankCount: number,
  thickness = 16
): void {
  const { top, right, bottom, left } = geom;

  // Sombra proyectada suave bajo la plataforma sobre las ramas
  ctx.save();
  ctx.fillStyle = 'rgba(27, 17, 14, 0.28)';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y + thickness + 6);
  ctx.lineTo(right.x, right.y + thickness + 6);
  ctx.lineTo(bottom.x, bottom.y + thickness + 10);
  ctx.lineTo(left.x, left.y + thickness + 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Espesor lateral izquierdo (left -> bottom)
  ctx.fillStyle = WOOD_DARK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.lineTo(bottom.x, bottom.y + thickness);
  ctx.lineTo(left.x, left.y + thickness);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Espesor lateral derecho (bottom -> right)
  ctx.fillStyle = WOOD_DEEP;
  ctx.beginPath();
  ctx.moveTo(bottom.x, bottom.y);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(right.x, right.y + thickness);
  ctx.lineTo(bottom.x, bottom.y + thickness);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Superficie superior de tablas con variaciones cálidas
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.lineTo(left.x, left.y);
  ctx.closePath();
  ctx.fillStyle = WOOD_MID;
  ctx.fill();
  ctx.clip();

  const plankColors = ['#b8834d', '#ab7442', '#be8a55', '#9d673b', '#b27c48'];
  for (let i = 0; i < plankCount; i += 1) {
    const t0 = i / plankCount;
    const t1 = (i + 1) / plankCount;
    const a0 = lerpPt(top, left, t0);
    const a1 = lerpPt(top, left, t1);
    const b1 = lerpPt(right, bottom, t1);
    const b0 = lerpPt(right, bottom, t0);

    ctx.fillStyle = plankColors[i % plankColors.length];
    ctx.beginPath();
    ctx.moveTo(a0.x, a0.y);
    ctx.lineTo(b0.x, b0.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.lineTo(a1.x, a1.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(43, 30, 27, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(a0.x, a0.y);
    ctx.lineTo(b0.x, b0.y);
    ctx.stroke();

    const splitT = i % 2 === 0 ? 0.36 : 0.64;
    const s0 = lerpPt(a0, b0, splitT);
    const s1 = lerpPt(a1, b1, splitT);
    ctx.strokeStyle = 'rgba(43, 30, 27, 0.45)';
    ctx.beginPath();
    ctx.moveTo(s0.x, s0.y);
    ctx.lineTo(s1.x, s1.y);
    ctx.stroke();
  }

  const sheen = ctx.createLinearGradient(left.x, top.y, right.x, bottom.y);
  sheen.addColorStop(0, 'rgba(255, 224, 160, 0.14)');
  sheen.addColorStop(1, 'rgba(43, 30, 27, 0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(left.x - 4, top.y - 4, right.x - left.x + 8, bottom.y - top.y + 8);
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(right.x, right.y);
  ctx.lineTo(bottom.x, bottom.y);
  ctx.lineTo(left.x, left.y);
  ctx.closePath();
  ctx.stroke();
}

/**
 * Escalera colgante angulada en perspectiva isométrica (~27.5°) que coincide exactamente con
 * el borde frontal-izquierdo de la plataforma superior y se mece suavemente al subir/bajar.
 */
function drawAngledRopeLadder(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  isClimbing: boolean,
  isMoving: boolean
): void {
  const { topLeft, topRight, bottomLeft, bottomRight } = CANOPY_LADDER_GEOM;
  const segments = 16;

  const sampleSide = (top: ScenePoint2D, bot: ScenePoint2D, t: number): ScenePoint2D => {
    const base = lerpPt(top, bot, t);
    const sway = computeLadderSwayX(base.y, elapsedSec, isClimbing, isMoving);
    return { x: base.x + sway, y: base.y };
  };

  // Sombra sutil proyectada sobre el tronco detrás de la escalera
  ctx.save();
  ctx.strokeStyle = 'rgba(27, 17, 14, 0.28)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (const [top, bot] of [
    [topLeft, bottomLeft],
    [topRight, bottomRight],
  ] as const) {
    ctx.beginPath();
    for (let i = 0; i <= segments; i += 1) {
      const p = sampleSide(top, bot, i / segments);
      if (i === 0) ctx.moveTo(p.x + 6, p.y + 4);
      else ctx.lineTo(p.x + 6, p.y + 4);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Cuerdas laterales de cáñamo con curva suave de balanceo
  for (const [top, bot] of [
    [topLeft, bottomLeft],
    [topRight, bottomRight],
  ] as const) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    for (let i = 0; i <= segments; i += 1) {
      const p = sampleSide(top, bot, i / segments);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    ctx.strokeStyle = ROPE_LIGHT;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    for (let i = 0; i <= segments; i += 1) {
      const p = sampleSide(top, bot, i / segments);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // Peldaños inclinados al ángulo isométrico exacto de la plataforma superior (~27.5°)
  const rungCount = 11;
  for (let i = 0; i < rungCount; i += 1) {
    const t = (i + 0.6) / (rungCount + 0.35);
    const lPt = sampleSide(topLeft, bottomLeft, t);
    const rPt = sampleSide(topRight, bottomRight, t);

    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(lPt.x - 2, lPt.y - 1);
    ctx.lineTo(rPt.x + 2, rPt.y + 1);
    ctx.stroke();

    ctx.strokeStyle = WOOD_MID;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(lPt.x - 1, lPt.y - 0.5);
    ctx.lineTo(rPt.x + 1, rPt.y + 0.5);
    ctx.stroke();

    ctx.strokeStyle = WOOD_LIGHT;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(lPt.x - 1, lPt.y - 1.8);
    ctx.lineTo(rPt.x + 1, rPt.y - 0.8);
    ctx.stroke();

    // Nudos laterales
    for (const knot of [lPt, rPt]) {
      ctx.fillStyle = ROPE_SHADOW;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(knot.x, knot.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function evalBridgePoint(
  a: ScenePoint2D,
  b: ScenePoint2D,
  t: number,
  sagPx: number
): ScenePoint2D {
  const p = lerpPt(a, b, t);
  const arch = Math.sin(t * Math.PI) * sagPx;
  return { x: p.x, y: p.y + arch };
}

function drawBridgeBackAndPlanks(ctx: CanvasRenderingContext2D): void {
  const { startBack, startFront, endBack, endFront, sagPx } = CANOPY_BRIDGE_GEOM;
  const ropeHeight = 36;
  const stanchions = 7;

  // 1. Cuerda trasera y postes traseros (siempre detrás de Kaelo)
  for (let i = 0; i < stanchions; i += 1) {
    const t = i / (stanchions - 1);
    const p = evalBridgePoint(startBack, endBack, t, sagPx);
    if (i === 0 || i === stanchions - 1) {
      drawPost(ctx, p.x, p.y, ropeHeight + 8, 10);
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - ropeHeight);
      ctx.stroke();
      ctx.strokeStyle = ROPE_SHADOW;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - ropeHeight);
      ctx.stroke();
    }
  }

  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  for (let i = 0; i <= 16; i += 1) {
    const p = evalBridgePoint(startBack, endBack, i / 16, sagPx + 4);
    if (i === 0) ctx.moveTo(p.x, p.y - ropeHeight);
    else ctx.lineTo(p.x, p.y - ropeHeight);
  }
  ctx.stroke();

  ctx.strokeStyle = ROPE_SHADOW;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let i = 0; i <= 16; i += 1) {
    const p = evalBridgePoint(startBack, endBack, i / 16, sagPx + 4);
    if (i === 0) ctx.moveTo(p.x, p.y - ropeHeight);
    else ctx.lineTo(p.x, p.y - ropeHeight);
  }
  ctx.stroke();

  // 2. Tablas colgantes del puente conectando al píxel ambos lados
  const plankCount = 13;
  for (let i = 0; i < plankCount; i += 1) {
    const t0 = i / plankCount;
    const t1 = (i + 0.85) / plankCount;
    const b0 = evalBridgePoint(startBack, endBack, t0, sagPx);
    const b1 = evalBridgePoint(startBack, endBack, t1, sagPx);
    const f1 = evalBridgePoint(startFront, endFront, t1, sagPx);
    const f0 = evalBridgePoint(startFront, endFront, t0, sagPx);

    ctx.fillStyle = WOOD_DEEP;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f0.x, f0.y);
    ctx.lineTo(f1.x, f1.y);
    ctx.lineTo(f1.x, f1.y + 8);
    ctx.lineTo(f0.x, f0.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = i % 2 === 0 ? WOOD_LIGHT : WOOD_MID;
    ctx.beginPath();
    ctx.moveTo(b0.x, b0.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.lineTo(f1.x, f1.y);
    ctx.lineTo(f0.x, f0.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawBridgeFrontRope(ctx: CanvasRenderingContext2D): void {
  const { startFront, endFront, sagPx } = CANOPY_BRIDGE_GEOM;
  const ropeHeight = 36;
  const stanchions = 7;

  for (let i = 0; i < stanchions; i += 1) {
    const t = i / (stanchions - 1);
    const p = evalBridgePoint(startFront, endFront, t, sagPx);
    if (i === 0 || i === stanchions - 1) {
      drawPost(ctx, p.x, p.y + 4, ropeHeight + 10, 11);
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 2);
      ctx.lineTo(p.x, p.y - ropeHeight);
      ctx.stroke();
      ctx.strokeStyle = ROPE_LIGHT;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 2);
      ctx.lineTo(p.x, p.y - ropeHeight);
      ctx.stroke();
    }
  }

  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let i = 0; i <= 16; i += 1) {
    const p = evalBridgePoint(startFront, endFront, i / 16, sagPx + 4);
    if (i === 0) ctx.moveTo(p.x, p.y - ropeHeight);
    else ctx.lineTo(p.x, p.y - ropeHeight);
  }
  ctx.stroke();

  ctx.strokeStyle = ROPE_LIGHT;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i <= 16; i += 1) {
    const p = evalBridgePoint(startFront, endFront, i / 16, sagPx + 4);
    if (i === 0) ctx.moveTo(p.x, p.y - ropeHeight);
    else ctx.lineTo(p.x, p.y - ropeHeight);
  }
  ctx.stroke();
}

/**
 * Renderizador dedicado para las Copas del Árbol-Refugio:
 * - Vista estática cacheada del Valle desde las alturas.
 * - Plataformas (superior, inferior y porche completo de la casa), escalera angulada con balanceo
 *   y puente colgante dibujados en 2 pasadas reales siempre visibles (sin barandas fantasma).
 */
export class TreeCanopyRenderer {
  private readonly images = new Map<string, HTMLImageElement>();
  private backdropCanvas: HTMLCanvasElement | null = null;
  private backdropReadyCount = 0;

  constructor() {
    for (const url of Object.values(VALLEY_BACKDROP_ASSETS)) {
      const img = new Image();
      img.src = url;
      this.images.set(url, img);
    }
  }

  public renderValleyBelowBackdrop(
    ctx: CanvasRenderingContext2D,
    sceneW: number,
    sceneH: number
  ): void {
    let loaded = 0;
    for (const img of this.images.values()) {
      if (img.complete && img.naturalWidth > 0) loaded += 1;
    }

    if (!this.backdropCanvas || loaded !== this.backdropReadyCount) {
      this.backdropReadyCount = loaded;
      this.backdropCanvas = this.buildValleyBackdropCanvas(sceneW, sceneH);
    }

    ctx.drawImage(this.backdropCanvas, 0, 0, sceneW, sceneH);
  }

  /**
   * Pasada 1 (DETRÁS de Kaelo): pisos de las 3 plataformas (superior, inferior y porche completo
   * de la casa), soportes del porche, barandas traseras, escalera angulada y puente trasero.
   */
  public renderBackStructures(
    ctx: CanvasRenderingContext2D,
    elapsedSec: number,
    isClimbing: boolean,
    isMoving: boolean
  ): void {
    // 1. Plataforma Superior (piso + barandas traseras, SIN telescopio fijo)
    drawIsoWoodenDeck(ctx, CANOPY_UPPER_PLATFORM, 7, 14);
    drawRailSegment(ctx, CANOPY_UPPER_PLATFORM.left, CANOPY_UPPER_PLATFORM.top, 38, 1);
    drawRailSegment(ctx, CANOPY_UPPER_PLATFORM.top, CANOPY_UPPER_PLATFORM.right, 38, 1);

    // 2. Plataforma Inferior ampliada y pegada al hueco del tronco (baranda trasera-izquierda completa detrás de la escalera)
    drawIsoWoodenDeck(ctx, CANOPY_LOWER_PLATFORM, 12, 16);
    drawRailSegment(ctx, CANOPY_LOWER_PLATFORM.left, CANOPY_LOWER_PLATFORM.top, 40, 2);
    drawRailSegment(
      ctx,
      CANOPY_LOWER_PLATFORM.top,
      lerpPt(CANOPY_LOWER_PLATFORM.top, CANOPY_LOWER_PLATFORM.right, 0.44),
      40,
      0
    );

    // 3. Porche completo de la Casa (soportes + piso + tramo trasero-izquierdo antes del puente)
    drawPorchSupportStruts(ctx, CANOPY_HOUSE_PORCH);
    drawIsoWoodenDeck(ctx, CANOPY_HOUSE_PORCH, 7, 15);
    drawRailSegment(ctx, CANOPY_HOUSE_PORCH.top, CANOPY_BRIDGE_GEOM.endBack, 38, 0);

    // 4. Escalera colgante angulada con balanceo suave
    drawAngledRopeLadder(ctx, elapsedSec, isClimbing, isMoving);

    // 5. Puente colgante: cuerda trasera + tablas arqueadas uniendo ambos pisos al píxel
    drawBridgeBackAndPlanks(ctx);
  }

  /**
   * Pasada 2 (SIEMPRE VISIBLE, DELANTE de Kaelo): barandas frontales de las 3 plataformas y
   * cuerda frontal del puente colgante para profundidad 3D continua sin barandas fantasma.
   */
  public renderFrontStructures(ctx: CanvasRenderingContext2D): void {
    // Barandas frontales de Plataforma Superior (con abertura exacta para la escalera angulada)
    drawRailSegment(ctx, CANOPY_UPPER_PLATFORM.left, CANOPY_LADDER_GEOM.topLeft, 38, 0);
    drawRailSegment(ctx, CANOPY_LADDER_GEOM.topRight, CANOPY_UPPER_PLATFORM.bottom, 38, 0);
    drawRailSegment(ctx, CANOPY_UPPER_PLATFORM.bottom, CANOPY_UPPER_PLATFORM.right, 38, 1);

    // Barandas frontales de Plataforma Inferior ampliada (abertura frontal-derecha exacta hacia el puente)
    drawRailSegment(ctx, CANOPY_LOWER_PLATFORM.left, CANOPY_LOWER_PLATFORM.bottom, 40, 2);
    drawRailSegment(ctx, CANOPY_LOWER_PLATFORM.bottom, CANOPY_BRIDGE_GEOM.startFront, 40, 2);

    // Cuerda frontal del puente colgante
    drawBridgeFrontRope(ctx);

    // Barandas frontales completas del Porche de la Casa (siempre visibles delante de Kaelo)
    drawRailSegment(ctx, CANOPY_HOUSE_PORCH.left, CANOPY_HOUSE_PORCH.bottom, 38, 2);
    drawRailSegment(ctx, CANOPY_HOUSE_PORCH.bottom, CANOPY_HOUSE_PORCH.right, 38, 1);
  }

  public dispose(): void {
    this.backdropCanvas = null;
    this.images.clear();
  }

  private buildValleyBackdropCanvas(w: number, h: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.fillStyle = '#5c723b';
    ctx.fillRect(0, 0, w, h);

    const grassImg = this.images.get(VALLEY_BACKDROP_ASSETS.grass);
    if (grassImg && grassImg.complete && grassImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      const tile = 160;
      for (let y = 0; y < h; y += tile) {
        for (let x = 0; x < w; x += tile) {
          ctx.drawImage(grassImg, x, y, tile, tile);
        }
      }
    }

    ctx.save();
    const isoW = 112;
    const isoH = 58;
    for (let row = -2; row < h / isoH + 4; row += 1) {
      for (let col = -2; col < w / isoW + 4; col += 1) {
        const cx = col * isoW + (row % 2 === 0 ? 0 : isoW * 0.5);
        const cy = row * isoH;
        if ((col * 7 + row * 13) % 3 === 0) {
          ctx.fillStyle = 'rgba(245, 224, 152, 0.045)';
          ctx.beginPath();
          ctx.moveTo(cx, cy - isoH * 0.5);
          ctx.lineTo(cx + isoW * 0.5, cy);
          ctx.lineTo(cx, cy + isoH * 0.5);
          ctx.lineTo(cx - isoW * 0.5, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();

    const dirtImg = this.images.get(VALLEY_BACKDROP_ASSETS.dirt);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(700, 1140, 480, 140, 0, 0, Math.PI * 2);
    ctx.ellipse(260, 1120, 240, 95, -0.35, 0, Math.PI * 2);
    ctx.ellipse(1120, 1110, 250, 95, 0.32, 0, Math.PI * 2);
    ctx.clip();
    if (dirtImg && dirtImg.complete && dirtImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      const tile = 150;
      for (let y = 920; y < h + tile; y += tile) {
        for (let x = 0; x < w + tile; x += tile) {
          ctx.drawImage(dirtImg, x, y, tile, tile);
        }
      }
    } else {
      ctx.fillStyle = '#a87447';
      ctx.fillRect(0, 940, w, h - 940);
    }
    ctx.restore();

    ctx.imageSmoothingEnabled = false;
    for (const p of VALLEY_BACKDROP_PROPS) {
      const img = this.images.get(p.url);
      if (!img || !img.complete || img.naturalWidth === 0) continue;
      ctx.fillStyle = 'rgba(27, 17, 14, 0.22)';
      ctx.beginPath();
      ctx.ellipse(
        p.x + p.w * 0.44,
        p.y + p.h * 0.9,
        p.w * 0.34,
        p.h * 0.11,
        -0.25,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.drawImage(img, p.x, p.y, p.w, p.h);
    }

    const fireGlow = ctx.createRadialGradient(700, 1190, 8, 700, 1190, 145);
    fireGlow.addColorStop(0, 'rgba(255, 176, 78, 0.42)');
    fireGlow.addColorStop(0.55, 'rgba(255, 148, 56, 0.16)');
    fireGlow.addColorStop(1, 'rgba(255, 148, 56, 0)');
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(700, 1190, 145, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(34, 28, 22, 0.15)';
    ctx.fillRect(0, 0, w, h);

    return canvas;
  }
}
