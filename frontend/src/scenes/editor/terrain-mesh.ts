import * as THREE from 'three';
import { getAssetById } from '../../assets/library';
import {
  ELEVATION_STEP_Y,
  getElevationAt,
  getHexPolygonVerticesXZ,
  getOppositeCorner,
  isTileInsideMapShape,
  type DiagonalTileOverlay,
  type MapDocument,
  type RampDirection,
  type TileSplitCorner,
} from '../../core/map-editor';
import type { PixelMaterialPalette } from './pixel-textures';
import type { EditorTextureCache } from './texture-cache';
import { CORNER_TRIANGLES_LOCAL } from './triangle-geometry';

export const WATER_SURFACE_Y = -0.22;
const LAND_BLOCK_HEIGHT = 0.28;
const DIORAMA_SKIRT_DEPTH = 1.65;
const WATER_EDGE_DEPTH = 0.34;

export function isWaterTerrainId(terrainId: string | null | undefined): boolean {
  return terrainId === 'terrain-water-pond' || terrainId === 'terrain-water-river';
}

function getWorldUvSpan(terrainId: string): number {
  if (terrainId === 'terrain-soil-tilled' || terrainId === 'terrain-stone-cobble') {
    return 2.0;
  }
  return 3.0;
}

interface MeshAccumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
}

function createAccumulator(): MeshAccumulator {
  return { positions: [], normals: [], uvs: [] };
}

function pushTriangle3D(
  acc: MeshAccumulator,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  uvSpan: number
): void {
  const ux = x1 - x0;
  const uy = y1 - y0;
  const uz = z1 - z0;
  const vx = x2 - x0;
  const vy = y2 - y0;
  const vz = z2 - z0;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  if (ny < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }

  acc.positions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
  acc.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  acc.uvs.push(x0 / uvSpan, -z0 / uvSpan, x1 / uvSpan, -z1 / uvSpan, x2 / uvSpan, -z2 / uvSpan);
}

function pushWallQuad(
  acc: MeshAccumulator,
  px: number,
  pz: number,
  qx: number,
  qz: number,
  topY0: number,
  topY1: number,
  bottomY0: number,
  bottomY1: number,
  vRepeatScale = 1
): void {
  const ex = qx - px;
  const ez = qz - pz;
  const edgeLen = Math.hypot(ex, ez) || 1;
  // Normal saliente en XZ (derecha del vector CCW p->q)
  const nx = -ez / edgeLen;
  const nz = ex / edgeLen;

  const h0 = Math.max(0.05, topY0 - bottomY0);
  const h1 = Math.max(0.05, topY1 - bottomY1);
  const vBot0 = 1 - (h0 / ELEVATION_STEP_Y) * vRepeatScale;
  const vBot1 = 1 - (h1 / ELEVATION_STEP_Y) * vRepeatScale;

  acc.positions.push(
    px,
    topY0,
    pz,
    px,
    bottomY0,
    pz,
    qx,
    bottomY1,
    qz,
    px,
    topY0,
    pz,
    qx,
    bottomY1,
    qz,
    qx,
    topY1,
    qz
  );
  for (let i = 0; i < 6; i += 1) {
    acc.normals.push(nx, 0, nz);
  }
  acc.uvs.push(0, 1, 0, vBot0, edgeLen, vBot1, 0, 1, edgeLen, vBot1, edgeLen, 1);
}

function buildBufferGeometry(acc: MeshAccumulator): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

interface CornerHeights {
  nw: number;
  ne: number;
  sw: number;
  se: number;
  center: number;
}

function getTileCornerHeights(
  map: MapDocument,
  rampsByCell: ReadonlyMap<number, RampDirection>,
  x: number,
  y: number,
  isWater: boolean
): CornerHeights {
  const baseY = getElevationAt(map, x, y) * ELEVATION_STEP_Y;
  if (isWater) {
    const wy = baseY + WATER_SURFACE_Y;
    return { nw: wy, ne: wy, sw: wy, se: wy, center: wy };
  }

  const rampDir = rampsByCell.get(y * map.width + x);
  if (!rampDir) {
    return { nw: baseY, ne: baseY, sw: baseY, se: baseY, center: baseY };
  }

  const hi = baseY + ELEVATION_STEP_Y;
  const mid = baseY + ELEVATION_STEP_Y * 0.5;
  switch (rampDir) {
    case 'n':
      return { nw: hi, ne: hi, sw: baseY, se: baseY, center: mid };
    case 's':
      return { nw: baseY, ne: baseY, sw: hi, se: hi, center: mid };
    case 'e':
      return { nw: baseY, ne: hi, sw: baseY, se: hi, center: mid };
    case 'w':
      return { nw: hi, ne: baseY, sw: hi, se: baseY, center: mid };
  }
}

function getNeighborEdgeSurfaceHeights(
  map: MapDocument,
  diagonalByCell: ReadonlyMap<number, DiagonalTileOverlay>,
  rampsByCell: ReadonlyMap<number, RampDirection>,
  nx: number,
  ny: number,
  sharedEdgeOnNeighbor: 'n' | 's' | 'w' | 'e',
  minWorldBottomY: number,
  hideOuterDioramaSkirt = false
): { y0: number; y1: number; isWaterOrOutside: boolean } {
  if (!isTileInsideMapShape(map, nx, ny)) {
    if (hideOuterDioramaSkirt) {
      return { y0: Infinity, y1: Infinity, isWaterOrOutside: false };
    }
    return { y0: minWorldBottomY, y1: minWorldBottomY, isWaterOrOutside: true };
  }

  const idx = ny * map.width + nx;
  const baseTerrain = map.terrainPalette[map.terrainCells[idx]] ?? map.baseTerrainId;
  const diag = diagonalByCell.get(idx);

  let edgeTerrain = baseTerrain;
  if (diag) {
    const covers =
      (diag.corner === 'nw' && (sharedEdgeOnNeighbor === 'n' || sharedEdgeOnNeighbor === 'w')) ||
      (diag.corner === 'ne' && (sharedEdgeOnNeighbor === 'n' || sharedEdgeOnNeighbor === 'e')) ||
      (diag.corner === 'sw' && (sharedEdgeOnNeighbor === 's' || sharedEdgeOnNeighbor === 'w')) ||
      (diag.corner === 'se' && (sharedEdgeOnNeighbor === 's' || sharedEdgeOnNeighbor === 'e'));
    if (covers) {
      edgeTerrain = diag.terrainId;
    }
  }

  const isWater = isWaterTerrainId(edgeTerrain);
  const h = getTileCornerHeights(map, rampsByCell, nx, ny, isWater);

  // Orden de las esquinas visto desde el vecino hacia el tile actual (emparejado con p -> q del tile actual)
  if (sharedEdgeOnNeighbor === 'e') {
    return { y0: h.ne, y1: h.se, isWaterOrOutside: isWater };
  }
  if (sharedEdgeOnNeighbor === 'w') {
    return { y0: h.sw, y1: h.nw, isWaterOrOutside: isWater };
  }
  if (sharedEdgeOnNeighbor === 's') {
    return { y0: h.se, y1: h.sw, isWaterOrOutside: isWater };
  }
  return { y0: h.nw, y1: h.ne, isWaterOrOutside: isWater };
}

function encodeSplatChannel(terrainId: string): [number, number, number, number] {
  switch (terrainId) {
    case 'terrain-dirt-path':
      return [255, 0, 0, 0];
    case 'terrain-grass-flowers':
      return [0, 255, 0, 0];
    case 'terrain-shore-sand':
      return [0, 0, 255, 0];
    case 'terrain-stone-cobble':
      return [0, 0, 0, 255];
    default:
      // terrain-grass-warm (y respaldo base) => canal implícito (0,0,0,0)
      return [0, 0, 0, 0];
  }
}

/**
 * Renderiza toda la superficie del mapa jugable y del Editor con:
 * - Silueta externa hexagonal (`shape: 'hex'`) o rectangular (`shape: 'rect'`).
 * - Terreno orgánico mediante *Pixel-Quantized Terrain Splatting* en shader sobre
 *   `MeshLambertMaterial` (transiciones pixel art nítidas sin esquinas rectas en L,
 *   en un único draw call con iluminación dinámica y sombras reales de Three.js).
 * - Sistema de relieve por niveles discretos (`elevationCells`) con riscos rocosos automáticos,
 *   depresiones (cráter/río) y rampas continuas transitables.
 * - Grilla de cuadrados (`G`) y subdivisión triangular (`T`) recortadas al polígono del mapa.
 */
export interface TerrainMeshLayerOptions {
  /** En la escena jugable el horizonte natural continuo rodea el mapa, sin falda de diorama ni caída al vacío. */
  hideOuterDioramaSkirt?: boolean;
}

export class TerrainMeshLayer {
  public readonly group = new THREE.Group();

  private readonly textureCache: EditorTextureCache;
  private readonly pixelPalette: PixelMaterialPalette;
  private readonly hideOuterDioramaSkirt: boolean;

  private readonly terrainGroup = new THREE.Group();
  private readonly squareGridGroup = new THREE.Group();
  private readonly triangleGridGroup = new THREE.Group();
  private readonly frameGroup = new THREE.Group();

  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private gridVisible = true;
  private triangleGridVisible = false;

  constructor(
    textureCache: EditorTextureCache,
    pixelPalette: PixelMaterialPalette,
    options: TerrainMeshLayerOptions = {}
  ) {
    this.textureCache = textureCache;
    this.pixelPalette = pixelPalette;
    this.hideOuterDioramaSkirt = Boolean(options.hideOuterDioramaSkirt);

    this.group.add(this.frameGroup);
    this.group.add(this.terrainGroup);
    this.group.add(this.squareGridGroup);
    this.group.add(this.triangleGridGroup);
  }

  public rebuild(map: MapDocument): void {
    this.clearDynamicMeshes();
    const minElevLevel = this.computeMinElevationLevel(map);
    const minWorldBottomY = minElevLevel * ELEVATION_STEP_Y - LAND_BLOCK_HEIGHT;
    const skirtBottomY = minWorldBottomY - DIORAMA_SKIRT_DEPTH;
    this.buildTerrainMeshes(map, skirtBottomY);
    if (!this.hideOuterDioramaSkirt) {
      this.buildDioramaBase(map, minWorldBottomY, skirtBottomY);
    }
    this.buildGridLines(map);
    this.syncGridVisibility();
  }

  public setGridVisible(visible: boolean): void {
    this.gridVisible = visible;
    this.syncGridVisibility();
  }

  public isGridVisible(): boolean {
    return this.gridVisible;
  }

  public setTriangleGridVisible(visible: boolean): void {
    this.triangleGridVisible = visible;
    this.syncGridVisibility();
  }

  public isTriangleGridVisible(): boolean {
    return this.triangleGridVisible;
  }

  public dispose(): void {
    this.clearDynamicMeshes();
  }

  private syncGridVisibility(): void {
    this.squareGridGroup.visible = this.gridVisible;
    this.triangleGridGroup.visible = this.triangleGridVisible;
  }

  private computeMinElevationLevel(map: MapDocument): number {
    if (!map.elevationCells || map.elevationCells.length === 0) return 0;
    let min = 0;
    for (let i = 0; i < map.elevationCells.length; i += 1) {
      if (map.elevationCells[i] < min) min = map.elevationCells[i];
    }
    return min;
  }

  private getSeamlessTexture(terrainId: string): THREE.Texture {
    const asset = getAssetById(terrainId);
    const fallbackColor = asset?.colorHint ?? '#7c964c';
    return this.textureCache.getSeamlessTerrainTexture(
      asset?.spriteUrl ?? './assets/library/terrenos/terrain-grass-warm.png',
      fallbackColor
    );
  }

  /**
   * Genera una textura de pesos RGBA (2× resolución por tile) para el splatting orgánico
   * entre pasto cálido, pasto con flores, camino de tierra, arena de orilla y empedrado.
   */
  private buildLandSplatTexture(
    map: MapDocument,
    diagonalByCell: ReadonlyMap<number, DiagonalTileOverlay>
  ): THREE.DataTexture {
    const sw = map.width * 2;
    const sh = map.height * 2;
    const data = new Uint8Array(sw * sh * 4);

    const resolveSubTerrain = (tx: number, ty: number, subX: 0 | 1, subY: 0 | 1): string => {
      if (!isTileInsideMapShape(map, tx, ty)) return 'terrain-grass-warm';
      const idx = ty * map.width + tx;
      const base = map.terrainPalette[map.terrainCells[idx]] ?? map.baseTerrainId;
      const diag = diagonalByCell.get(idx);
      let resolved = base;
      if (diag) {
        const fx = subX === 0 ? 0.25 : 0.75;
        const fz = subY === 0 ? 0.25 : 0.75;
        const inDiag =
          diag.corner === 'nw'
            ? fx + fz <= 1
            : diag.corner === 'se'
              ? fx + fz >= 1
              : diag.corner === 'ne'
                ? fz <= fx
                : fz >= fx;
        if (inDiag) resolved = diag.terrainId;
      }
      // Para celdas de agua, aportamos tono arenoso/tierra cálida hacia la orilla terrestre adyacente
      if (isWaterTerrainId(resolved)) {
        return 'terrain-shore-sand';
      }
      return resolved;
    };

    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        for (let sy = 0 as 0 | 1; sy <= 1; sy = (sy + 1) as 0 | 1) {
          for (let sx = 0 as 0 | 1; sx <= 1; sx = (sx + 1) as 0 | 1) {
            const terrainId = resolveSubTerrain(x, y, sx, sy);
            const [r, g, b, a] = encodeSplatChannel(terrainId);
            const px = x * 2 + sx;
            const py = y * 2 + sy;
            const off = (py * sw + px) * 4;
            data[off] = r;
            data[off + 1] = g;
            data[off + 2] = b;
            data[off + 3] = a;
          }
        }
      }
    }

    const tex = new THREE.DataTexture(data, sw, sh, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.ownedTextures.push(tex);
    return tex;
  }

  /**
   * Material `MeshLambertMaterial` con Pixel-Quantized Terrain Splatting:
   * mantiene iluminación dinámica, luces puntuales (fogata/faroles) y sombras suaves,
   * reemplazando las uniones rectas 90° por bordes orgánicos pixel art nítidos estilo Sea of Stars.
   */
  private createOrganicLandMaterial(
    map: MapDocument,
    splatTex: THREE.DataTexture
  ): THREE.MeshLambertMaterial {
    const texGrass = this.getSeamlessTexture('terrain-grass-warm');
    const texFlowers = this.getSeamlessTexture('terrain-grass-flowers');
    const texDirt = this.getSeamlessTexture('terrain-dirt-path');
    const texSand = this.getSeamlessTexture('terrain-shore-sand');
    const texCobble = this.getSeamlessTexture('terrain-stone-cobble');

    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSplatMap = { value: splatTex };
      shader.uniforms.uTexGrass = { value: texGrass };
      shader.uniforms.uTexFlowers = { value: texFlowers };
      shader.uniforms.uTexDirt = { value: texDirt };
      shader.uniforms.uTexSand = { value: texSand };
      shader.uniforms.uTexCobble = { value: texCobble };
      shader.uniforms.uMapSize = { value: new THREE.Vector2(map.width, map.height) };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldPos;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uSplatMap;
uniform sampler2D uTexGrass;
uniform sampler2D uTexFlowers;
uniform sampler2D uTexDirt;
uniform sampler2D uTexSand;
uniform sampler2D uTexCobble;
uniform vec2 uMapSize;
varying vec3 vTerrainWorldPos;

float terrainHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float terrainValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = terrainHash21(i);
  float b = terrainHash21(i + vec2(1.0, 0.0));
  float c = terrainHash21(i + vec2(0.0, 1.0));
  float d = terrainHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}`
        )
        .replace(
          '#include <map_fragment>',
          `
// Cuantizamos a rejilla pixel-art (16 texels/tile) para obtener bordes orgánicos nítidos sin blur
vec2 qWorld = (floor(vTerrainWorldPos.xz * 16.0) + 0.5) / 16.0;
vec2 splatUv = clamp(qWorld / uMapSize, vec2(0.001), vec2(0.999));

// Ligera distorsión orgánica cuantizada de las fronteras entre terrenos
float nCoarse = terrainValueNoise(qWorld * 1.85) - 0.5;
float nFine = terrainValueNoise(qWorld * 4.7 + vec2(13.7, 7.3)) - 0.5;
vec2 warpOffset = vec2(nCoarse * 0.42 + nFine * 0.16, (terrainValueNoise(qWorld * 1.9 + vec2(29.1, 11.4)) - 0.5) * 0.42 + nFine * 0.16);
vec2 warpedUv = clamp((qWorld + warpOffset) / uMapSize, vec2(0.001), vec2(0.999));

vec4 s = texture2D(uSplatMap, warpedUv);
float wDirt = s.r;
float wFlowers = s.g;
float wSand = s.b;
float wCobble = s.a;
float wGrass = max(0.0, 1.0 - (wDirt + wFlowers + wSand + wCobble));

// Micro-ruido pixelado para mechones nítidos en la frontera
float tuftJitter = (terrainHash21(floor(vTerrainWorldPos.xz * 16.0)) - 0.5) * 0.14;
wGrass += tuftJitter * 0.6;
wDirt -= tuftJitter * 0.45;
wFlowers += tuftJitter * 0.35;

vec2 uv3 = vec2(vTerrainWorldPos.x / 3.0, -vTerrainWorldPos.z / 3.0);
vec2 uv2 = vec2(vTerrainWorldPos.x / 2.0, -vTerrainWorldPos.z / 2.0);

vec3 colGrass = texture2D(uTexGrass, uv3).rgb;
vec3 colFlowers = texture2D(uTexFlowers, uv3).rgb;
vec3 colDirt = texture2D(uTexDirt, uv3).rgb;
vec3 colSand = texture2D(uTexSand, uv3).rgb;
vec3 colCobble = texture2D(uTexCobble, uv2).rgb;

// Selección nítida de terreno ganador + sombra cálida de 1px en el borde pasto/camino
float bestW = wGrass;
float secondW = -1.0;
vec3 chosenCol = colGrass;
bool chosenIsGrass = true;

if (wFlowers > bestW) {
  secondW = bestW;
  bestW = wFlowers;
  chosenCol = colFlowers;
  chosenIsGrass = true;
} else if (wFlowers > secondW) {
  secondW = wFlowers;
}

if (wDirt > bestW) {
  secondW = bestW;
  bestW = wDirt;
  chosenCol = colDirt;
  chosenIsGrass = false;
} else if (wDirt > secondW) {
  secondW = wDirt;
}

if (wSand > bestW) {
  secondW = bestW;
  bestW = wSand;
  chosenCol = colSand;
  chosenIsGrass = false;
} else if (wSand > secondW) {
  secondW = wSand;
}

if (wCobble > bestW) {
  secondW = bestW;
  bestW = wCobble;
  chosenCol = colCobble;
  chosenIsGrass = false;
} else if (wCobble > secondW) {
  secondW = wCobble;
}

// Sutil borde sombreado cálido donde el pasto muerde sobre tierra/arena/empedrado (estética hi-bit)
float seamDelta = bestW - secondW;
if (!chosenIsGrass && seamDelta < 0.16 && (wGrass + wFlowers) > 0.22) {
  chosenCol *= 0.90;
} else if (chosenIsGrass && seamDelta < 0.08 && (wDirt + wSand + wCobble) > 0.25) {
  chosenCol *= 0.96;
}

diffuseColor.rgb *= chosenCol;
`
        );
    };

    mat.customProgramCacheKey = () => 'kimawen-organic-land-splat-v1';
    this.ownedMaterials.push(mat);
    return mat;
  }

  private createWaterMaterial(terrainId: string): THREE.MeshLambertMaterial {
    const texture = this.getSeamlessTexture(terrainId);
    const mat = new THREE.MeshLambertMaterial({
      map: texture,
      color: 0xffffff,
    });
    this.ownedMaterials.push(mat);
    return mat;
  }

  private buildTerrainMeshes(map: MapDocument, minWorldBottomY: number): void {
    const diagonalByCell = new Map<number, DiagonalTileOverlay>();
    for (const entry of map.diagonalTiles ?? []) {
      diagonalByCell.set(entry.y * map.width + entry.x, entry);
    }

    const rampsByCell = new Map<number, RampDirection>();
    for (const ramp of map.ramps ?? []) {
      rampsByCell.set(ramp.y * map.width + ramp.x, ramp.upDir);
    }

    const landAccum = createAccumulator();
    const waterAccums = new Map<string, MeshAccumulator>();
    const waterSideAccum = createAccumulator();
    const bankAccum = createAccumulator();
    const cliffAccum = createAccumulator();

    const getWaterAccum = (terrainId: string): MeshAccumulator => {
      const existing = waterAccums.get(terrainId);
      if (existing) return existing;
      const created = createAccumulator();
      waterAccums.set(terrainId, created);
      return created;
    };

    const emitEdgeWall = (
      px: number,
      pz: number,
      qx: number,
      qz: number,
      topY0: number,
      topY1: number,
      neighborY0: number,
      neighborY1: number
    ): void => {
      const maxDrop = Math.max(topY0 - neighborY0, topY1 - neighborY1);
      if (maxDrop <= 0.05) return;
      const bot0 = Math.min(topY0, neighborY0);
      const bot1 = Math.min(topY1, neighborY1);
      if (maxDrop >= 0.48) {
        pushWallQuad(cliffAccum, px, pz, qx, qz, topY0, topY1, bot0, bot1, 1);
      } else {
        pushWallQuad(bankAccum, px, pz, qx, qz, topY0, topY1, bot0, bot1, 1.5);
      }
    };

    const addHalfTriangle = (
      x: number,
      y: number,
      corner: TileSplitCorner,
      terrainId: string,
      oppositeIsWater: boolean
    ): void => {
      const water = isWaterTerrainId(terrainId);
      const h = getTileCornerHeights(map, rampsByCell, x, y, water);
      const cornerY = (lx: number, lz: number): number => {
        if (lx === 0 && lz === 0) return h.nw;
        if (lx === 1 && lz === 0) return h.ne;
        if (lx === 0 && lz === 1) return h.sw;
        return h.se;
      };

      const [a, b, c] = CORNER_TRIANGLES_LOCAL[corner];
      const ax = x + a[0];
      const az = y + a[1];
      const ay = cornerY(a[0], a[1]);
      const bx = x + b[0];
      const bz = y + b[1];
      const by = cornerY(b[0], b[1]);
      const cx = x + c[0];
      const cz = y + c[1];
      const cy = cornerY(c[0], c[1]);

      if (water) {
        pushTriangle3D(
          getWaterAccum(terrainId),
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          cx,
          cy,
          cz,
          getWorldUvSpan(terrainId)
        );
        return;
      }

      pushTriangle3D(landAccum, ax, ay, az, bx, by, bz, cx, cy, cz, 3.0);

      // Talud diagonal en hipotenusa si la mitad opuesta es agua
      if (oppositeIsWater) {
        const waterY = getElevationAt(map, x, y) * ELEVATION_STEP_Y + WATER_SURFACE_Y;
        emitEdgeWall(bx, bz, cx, cz, by, cy, waterY, waterY);
      }

      // Taludes o riscos en los dos catetos cardinales
      if (corner === 'nw') {
        const west = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x - 1, y, 'e', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x, y, x, y + 1, h.nw, h.sw, west.y0, west.y1);
        const north = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x, y - 1, 's', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x + 1, y, x, y, h.ne, h.nw, north.y0, north.y1);
      } else if (corner === 'se') {
        const east = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x + 1, y, 'w', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x + 1, y + 1, x + 1, y, h.se, h.ne, east.y0, east.y1);
        const south = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x, y + 1, 'n', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x, y + 1, x + 1, y + 1, h.sw, h.se, south.y0, south.y1);
      } else if (corner === 'ne') {
        const north = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x, y - 1, 's', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x + 1, y, x, y, h.ne, h.nw, north.y0, north.y1);
        const east = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x + 1, y, 'w', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x + 1, y + 1, x + 1, y, h.se, h.ne, east.y0, east.y1);
      } else {
        const south = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x, y + 1, 'n', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x, y + 1, x + 1, y + 1, h.sw, h.se, south.y0, south.y1);
        const west = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x - 1, y, 'e', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x, y, x, y + 1, h.nw, h.sw, west.y0, west.y1);
      }
    };

    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        if (!isTileInsideMapShape(map, x, y)) continue;

        const cellIdx = y * map.width + x;
        const baseTerrainId = map.terrainPalette[map.terrainCells[cellIdx]] ?? map.baseTerrainId;
        const diag = diagonalByCell.get(cellIdx);

        if (diag) {
          const oppCorner = getOppositeCorner(diag.corner);
          addHalfTriangle(x, y, diag.corner, diag.terrainId, isWaterTerrainId(baseTerrainId));
          addHalfTriangle(x, y, oppCorner, baseTerrainId, isWaterTerrainId(diag.terrainId));
          continue;
        }

        const water = isWaterTerrainId(baseTerrainId);
        const h = getTileCornerHeights(map, rampsByCell, x, y, water);

        if (water) {
          const acc = getWaterAccum(baseTerrainId);
          const uvSpan = getWorldUvSpan(baseTerrainId);
          pushTriangle3D(acc, x, h.nw, y, x, h.sw, y + 1, x + 1, h.ne, y, uvSpan);
          pushTriangle3D(acc, x + 1, h.se, y + 1, x + 1, h.ne, y, x, h.sw, y + 1, uvSpan);

          // Sellar el borde exterior del mapa donde el agua llega al perímetro (solo en modo diorama)
          if (!this.hideOuterDioramaSkirt) {
            const waterCutBottom = h.nw - WATER_EDGE_DEPTH;
            const emitWaterPerimeterWall = (px: number, pz: number, qx: number, qz: number): void => {
              pushWallQuad(waterSideAccum, px, pz, qx, qz, h.nw, h.nw, waterCutBottom, waterCutBottom, 1);
              if (waterCutBottom - minWorldBottomY > 0.05) {
                pushWallQuad(cliffAccum, px, pz, qx, qz, waterCutBottom, waterCutBottom, minWorldBottomY, minWorldBottomY, 1);
              }
            };
            if (!isTileInsideMapShape(map, x - 1, y)) emitWaterPerimeterWall(x, y, x, y + 1);
            if (!isTileInsideMapShape(map, x + 1, y)) emitWaterPerimeterWall(x + 1, y + 1, x + 1, y);
            if (!isTileInsideMapShape(map, x, y - 1)) emitWaterPerimeterWall(x + 1, y, x, y);
            if (!isTileInsideMapShape(map, x, y + 1)) emitWaterPerimeterWall(x, y + 1, x + 1, y + 1);
          }
          continue;
        }

        // Subdivisión en 4 triángulos desde el centro del tile (isotrópica para rampas y terreno orgánico)
        const mx = x + 0.5;
        const mz = y + 0.5;
        pushTriangle3D(landAccum, x, h.nw, y, x, h.sw, y + 1, mx, h.center, mz, 3.0);
        pushTriangle3D(landAccum, x, h.sw, y + 1, x + 1, h.se, y + 1, mx, h.center, mz, 3.0);
        pushTriangle3D(landAccum, x + 1, h.se, y + 1, x + 1, h.ne, y, mx, h.center, mz, 3.0);
        pushTriangle3D(landAccum, x + 1, h.ne, y, x, h.nw, y, mx, h.center, mz, 3.0);

        // Emitimos taludes / riscos laterales SOLO donde hay caída hacia vecino o borde del mapa
        const west = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x - 1, y, 'e', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x, y, x, y + 1, h.nw, h.sw, west.y0, west.y1);

        const east = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x + 1, y, 'w', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x + 1, y + 1, x + 1, y, h.se, h.ne, east.y0, east.y1);

        const north = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x, y - 1, 's', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x + 1, y, x, y, h.ne, h.nw, north.y0, north.y1);

        const south = getNeighborEdgeSurfaceHeights(map, diagonalByCell, rampsByCell, x, y + 1, 'n', minWorldBottomY, this.hideOuterDioramaSkirt);
        emitEdgeWall(x, y + 1, x + 1, y + 1, h.sw, h.se, south.y0, south.y1);
      }
    }

    // 1. Malla única continua de tierra orgánica con splatting pixel-cuantizado
    if (landAccum.positions.length > 0) {
      const landGeo = buildBufferGeometry(landAccum);
      this.ownedGeometries.push(landGeo);
      const splatTex = this.buildLandSplatTexture(map, diagonalByCell);
      const landMat = this.createOrganicLandMaterial(map, splatTex);
      const landMesh = new THREE.Mesh(landGeo, landMat);
      landMesh.receiveShadow = true;
      this.terrainGroup.add(landMesh);
    }

    // 2. Mallas de agua (estanque y río)
    for (const [waterId, acc] of waterAccums.entries()) {
      if (acc.positions.length === 0) continue;
      const geo = buildBufferGeometry(acc);
      this.ownedGeometries.push(geo);
      const mat = this.createWaterMaterial(waterId);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.terrainGroup.add(mesh);
    }

    // 2b. Corte lateral de agua en bordes exteriores del mapa (cierra el río/estanque sin huecos)
    if (waterSideAccum.positions.length > 0) {
      const waterSideGeo = buildBufferGeometry(waterSideAccum);
      this.ownedGeometries.push(waterSideGeo);
      const waterSideMat = new THREE.MeshLambertMaterial({
        color: 0x366d77,
      });
      this.ownedMaterials.push(waterSideMat);
      const waterSideMesh = new THREE.Mesh(waterSideGeo, waterSideMat);
      waterSideMesh.receiveShadow = true;
      this.terrainGroup.add(waterSideMesh);
    }

    // 3. Taludes de orilla baja (tierra junto al agua)
    if (bankAccum.positions.length > 0) {
      const bankGeo = buildBufferGeometry(bankAccum);
      this.ownedGeometries.push(bankGeo);
      const bankMesh = new THREE.Mesh(bankGeo, this.pixelPalette.earthBank);
      bankMesh.receiveShadow = true;
      this.terrainGroup.add(bankMesh);
    }

    // 4. Riscos rocosos elevados (acantilados, mesetas y paredes del cráter)
    if (cliffAccum.positions.length > 0) {
      const cliffGeo = buildBufferGeometry(cliffAccum);
      this.ownedGeometries.push(cliffGeo);
      const cliffMesh = new THREE.Mesh(cliffGeo, this.pixelPalette.cliffRock);
      cliffMesh.castShadow = true;
      cliffMesh.receiveShadow = true;
      this.terrainGroup.add(cliffMesh);
    }
  }

  private buildDioramaBase(
    map: MapDocument,
    minWorldBottomY: number,
    skirtBottomY: number
  ): void {
    const baseMat = new THREE.MeshLambertMaterial({ color: 0x2b201b });
    this.ownedMaterials.push(baseMat);

    if (map.shape === 'hex') {
      // Tapa inferior interior (remetida hacia adentro para sellar el fondo sin sobresalir ni crear grietas)
      const verts = getHexPolygonVerticesXZ(map.width, map.height, 0.85);
      const shape = new THREE.Shape();
      shape.moveTo(verts[0].x, verts[0].z);
      for (let i = 1; i < verts.length; i += 1) {
        shape.lineTo(verts[i].x, verts[i].z);
      }
      shape.closePath();

      const capThickness = Math.max(0.35, minWorldBottomY - skirtBottomY);
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: capThickness,
        bevelEnabled: false,
      });
      extrudeGeo.rotateX(Math.PI / 2);
      this.ownedGeometries.push(extrudeGeo);

      const baseMesh = new THREE.Mesh(extrudeGeo, baseMat);
      baseMesh.position.y = minWorldBottomY - 0.04;
      baseMesh.receiveShadow = true;
      this.frameGroup.add(baseMesh);
      return;
    }

    const thickness = Math.max(0.4, minWorldBottomY - skirtBottomY);
    const baseGeo = new THREE.BoxGeometry(map.width, thickness, map.height);
    this.ownedGeometries.push(baseGeo);
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(map.width / 2, minWorldBottomY - thickness / 2, map.height / 2);
    baseMesh.receiveShadow = true;
    this.frameGroup.add(baseMesh);
  }

  private buildGridLines(map: MapDocument): void {
    const minorPositions: number[] = [];
    const majorPositions: number[] = [];
    const diagPositions: number[] = [];

    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        if (!isTileInsideMapShape(map, x, y)) continue;
        const gy = getElevationAt(map, x, y) * ELEVATION_STEP_Y + 0.014;
        const targetX = x % 8 === 0 ? majorPositions : minorPositions;
        const targetY = y % 8 === 0 ? majorPositions : minorPositions;

        targetX.push(x, gy, y, x, gy, y + 1);
        targetY.push(x, gy, y, x + 1, gy, y);

        if (!isTileInsideMapShape(map, x + 1, y)) {
          minorPositions.push(x + 1, gy, y, x + 1, gy, y + 1);
        }
        if (!isTileInsideMapShape(map, x, y + 1)) {
          minorPositions.push(x, gy, y + 1, x + 1, gy, y + 1);
        }

        const dy = gy + 0.002;
        diagPositions.push(x, dy, y, x + 1, dy, y + 1);
        diagPositions.push(x + 1, dy, y, x, dy, y + 1);
      }
    }

    const minorGeo = new THREE.BufferGeometry();
    minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorPositions, 3));
    const minorMat = new THREE.LineBasicMaterial({
      color: 0xfaf1df,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.ownedGeometries.push(minorGeo);
    this.ownedMaterials.push(minorMat);
    this.squareGridGroup.add(new THREE.LineSegments(minorGeo, minorMat));

    const majorGeo = new THREE.BufferGeometry();
    majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorPositions, 3));
    const majorMat = new THREE.LineBasicMaterial({
      color: 0xf3c784,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.ownedGeometries.push(majorGeo);
    this.ownedMaterials.push(majorMat);
    this.squareGridGroup.add(new THREE.LineSegments(majorGeo, majorMat));

    const diagGeo = new THREE.BufferGeometry();
    diagGeo.setAttribute('position', new THREE.Float32BufferAttribute(diagPositions, 3));
    const diagMat = new THREE.LineBasicMaterial({
      color: 0xffdf9e,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.ownedGeometries.push(diagGeo);
    this.ownedMaterials.push(diagMat);
    this.triangleGridGroup.add(new THREE.LineSegments(diagGeo, diagMat));
  }

  private clearDynamicMeshes(): void {
    this.terrainGroup.clear();
    this.squareGridGroup.clear();
    this.triangleGridGroup.clear();
    this.frameGroup.clear();

    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.length = 0;

    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries.length = 0;

    for (const tex of this.ownedTextures) {
      tex.dispose();
    }
    this.ownedTextures.length = 0;
  }
}
