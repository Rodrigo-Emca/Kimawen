import * as THREE from 'three';
import { getAssetById } from '../../assets/library';
import {
  ELEVATION_STEP_Y,
  getElevationAt,
  getTerrainAt,
  isTileInsideMapShape,
  type MapDocument,
} from '../../core/map-editor';
import { FIXED_ISOMETRIC_YAW_RAD, ISO_PITCH_RAD } from '../editor/camera-math';
import type { PixelMaterialPalette } from '../editor/pixel-textures';
import { isWaterTerrainId, WATER_SURFACE_Y } from '../editor/terrain-mesh';
import type { EditorTextureCache } from '../editor/texture-cache';

const HORIZON_INNER_RING = 14;
const HORIZON_OUTER_MARGIN = 40;
const HORIZON_COARSE_STEP = 4;
const FORESHORTEN_COMPENSATION = 1 / Math.cos(ISO_PITCH_RAD);

interface BorderSample {
  x: number;
  y: number;
  elev: number;
  isWater: boolean;
}

interface MeshAccumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
}

function createAccum(): MeshAccumulator {
  return { positions: [], normals: [], uvs: [] };
}

function pushQuadXZ(
  acc: MeshAccumulator,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  uvSpan: number
): void {
  acc.positions.push(
    x0, y, z0,
    x0, y, z1,
    x1, y, z0,
    x1, y, z1,
    x1, y, z0,
    x0, y, z1
  );
  for (let i = 0; i < 6; i += 1) {
    acc.normals.push(0, 1, 0);
  }
  acc.uvs.push(
    x0 / uvSpan, -z0 / uvSpan,
    x0 / uvSpan, -z1 / uvSpan,
    x1 / uvSpan, -z0 / uvSpan,
    x1 / uvSpan, -z1 / uvSpan,
    x1 / uvSpan, -z0 / uvSpan,
    x0 / uvSpan, -z1 / uvSpan
  );
}

function pushWallQuad(
  acc: MeshAccumulator,
  px: number,
  pz: number,
  qx: number,
  qz: number,
  topY: number,
  botY: number
): void {
  const ex = qx - px;
  const ez = qz - pz;
  const len = Math.hypot(ex, ez) || 1;
  const nx = -ez / len;
  const nz = ex / len;
  const h = Math.max(0.05, topY - botY);
  const vBot = 1 - h / ELEVATION_STEP_Y;

  acc.positions.push(
    px, topY, pz,
    px, botY, pz,
    qx, botY, qz,
    px, topY, pz,
    qx, botY, qz,
    qx, topY, qz
  );
  for (let i = 0; i < 6; i += 1) {
    acc.normals.push(nx, 0, nz);
  }
  acc.uvs.push(0, 1, 0, vBot, len, vBot, 0, 1, len, vBot, len, 1);
}

function buildGeometry(acc: MeshAccumulator): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export const BORDER_TREE_IDS = [
  'tree-pine-deep',
  'tree-pine-sunlit',
  'tree-oak-meadow',
  'tree-oak-autumn',
] as const;

export const BORDER_UNDERGROWTH_IDS = [
  'plant-bush-lush',
  'plant-bush-flowers',
  'plant-bush-berries',
  'res-rock-mossy',
] as const;

/**
 * Capa escénica de horizonte natural (solo en la escena jugable `WorldViewport`, nunca en `#dev-maps`).
 * Extiende visualmente el terreno (pradera, elevaciones perimetrales, continuación del río y un
 * bosque denso de borde) 40 tiles más allá del hexágono jugable, garantizando que el jugador
 * jamás vea fondo negro/vacío aunque camine hasta el límite o mire hacia afuera con la cámara.
 */
export class WorldHorizonLayer {
  public readonly group = new THREE.Group();

  private readonly textureCache: EditorTextureCache;
  private readonly pixelPalette: PixelMaterialPalette;
  private readonly terrainGroup = new THREE.Group();
  private readonly propsGroup = new THREE.Group();

  private readonly uprightGeometry: THREE.PlaneGeometry;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly spriteMaterials = new Map<string, THREE.MeshLambertMaterial>();
  private readonly depthMaterials = new Map<string, THREE.MeshDepthMaterial>();

  constructor(textureCache: EditorTextureCache, pixelPalette: PixelMaterialPalette) {
    this.textureCache = textureCache;
    this.pixelPalette = pixelPalette;

    this.uprightGeometry = new THREE.PlaneGeometry(1, 1);
    this.uprightGeometry.translate(0, 0.5, 0);
    const normalAttr = this.uprightGeometry.getAttribute('normal');
    const tiltedNormal = new THREE.Vector3(0, 0.72, 0.69).normalize();
    for (let i = 0; i < normalAttr.count; i += 1) {
      normalAttr.setXYZ(i, tiltedNormal.x, tiltedNormal.y, tiltedNormal.z);
    }
    normalAttr.needsUpdate = true;

    this.group.add(this.terrainGroup);
    this.group.add(this.propsGroup);
  }

  public rebuild(map: MapDocument): void {
    this.clearDynamic();

    // 1. Recolectar los tiles del perímetro interior real del mapa para empatar alturas y río
    const borderSamples: BorderSample[] = [];
    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
        if (!isTileInsideMapShape(map, x, y)) continue;
        const onEdge =
          !isTileInsideMapShape(map, x - 1, y) ||
          !isTileInsideMapShape(map, x + 1, y) ||
          !isTileInsideMapShape(map, x, y - 1) ||
          !isTileInsideMapShape(map, x, y + 1);
        if (!onEdge) continue;
        const terrainId = getTerrainAt(map, x, y);
        borderSamples.push({
          x: x + 0.5,
          y: y + 0.5,
          elev: getElevationAt(map, x, y),
          isWater: isWaterTerrainId(terrainId),
        });
      }
    }

    if (borderSamples.length === 0) return;

    const findNearestBorder = (px: number, pz: number): { sample: BorderSample; dist: number } => {
      let best = borderSamples[0];
      let bestDistSq = Infinity;
      for (let i = 0; i < borderSamples.length; i += 1) {
        const s = borderSamples[i];
        const dx = px - s.x;
        const dz = pz - s.y;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = s;
        }
      }
      return { sample: best, dist: Math.sqrt(bestDistSq) };
    };

    const landAccum = createAccum();
    const waterAccum = createAccum();
    const cliffAccum = createAccum();
    const bankAccum = createAccum();

    // 2. Anillo interior detallado (1×1 tile hasta HORIZON_INNER_RING) para empatar sin grietas
    const minInnerX = -HORIZON_INNER_RING;
    const maxInnerX = map.width + HORIZON_INNER_RING;
    const minInnerY = -HORIZON_INNER_RING;
    const maxInnerY = map.height + HORIZON_INNER_RING;

    const innerW = maxInnerX - minInnerX;
    const innerH = maxInnerY - minInnerY;
    const innerSurfY = new Float32Array(innerW * innerH);
    const innerHasCell = new Uint8Array(innerW * innerH);
    const innerIsWater = new Uint8Array(innerW * innerH);
    const innerDist = new Float32Array(innerW * innerH);

    for (let y = minInnerY; y < maxInnerY; y += 1) {
      for (let x = minInnerX; x < maxInnerX; x += 1) {
        if (isTileInsideMapShape(map, x, y)) continue;
        const { sample, dist } = findNearestBorder(x + 0.5, y + 0.5);
        if (dist > HORIZON_INNER_RING + 1.5) continue;

        const idx = (y - minInnerY) * innerW + (x - minInnerX);
        innerHasCell[idx] = 1;
        innerDist[idx] = dist;

        if (sample.isWater) {
          innerIsWater[idx] = 1;
          innerSurfY[idx] = sample.elev * ELEVATION_STEP_Y + WATER_SURFACE_Y;
          pushQuadXZ(waterAccum, x, y, x + 1, y + 1, innerSurfY[idx], 3.0);
        } else {
          // Conserva la elevación exacta del borde del mapa y se mantiene firme como bosque perimetral
          const elevLevel = sample.elev;
          innerSurfY[idx] = elevLevel * ELEVATION_STEP_Y;
          pushQuadXZ(landAccum, x, y, x + 1, y + 1, innerSurfY[idx], 3.0);
        }
      }
    }

    // Paredes/taludes entre tiles del anillo interior donde cambie la elevación o linde con el río exterior
    const getOuterOrMapHeight = (gx: number, gy: number): number => {
      if (isTileInsideMapShape(map, gx, gy)) {
        const tId = getTerrainAt(map, gx, gy);
        const base = getElevationAt(map, gx, gy) * ELEVATION_STEP_Y;
        return isWaterTerrainId(tId) ? base + WATER_SURFACE_Y : base;
      }
      if (gx >= minInnerX && gx < maxInnerX && gy >= minInnerY && gy < maxInnerY) {
        const nIdx = (gy - minInnerY) * innerW + (gx - minInnerX);
        if (innerHasCell[nIdx]) return innerSurfY[nIdx];
      }
      return 0;
    };

    const emitOuterWall = (
      px: number,
      pz: number,
      qx: number,
      qz: number,
      topY: number,
      neighborY: number
    ): void => {
      const drop = topY - neighborY;
      if (drop <= 0.05) return;
      if (drop >= 0.48) {
        pushWallQuad(cliffAccum, px, pz, qx, qz, topY, neighborY);
      } else {
        pushWallQuad(bankAccum, px, pz, qx, qz, topY, neighborY);
      }
    };

    for (let y = minInnerY; y < maxInnerY; y += 1) {
      for (let x = minInnerX; x < maxInnerX; x += 1) {
        const idx = (y - minInnerY) * innerW + (x - minInnerX);
        if (!innerHasCell[idx] || innerIsWater[idx]) continue;
        const h = innerSurfY[idx];
        emitOuterWall(x, y, x, y + 1, h, getOuterOrMapHeight(x - 1, y));
        emitOuterWall(x + 1, y + 1, x + 1, y, h, getOuterOrMapHeight(x + 1, y));
        emitOuterWall(x + 1, y, x, y, h, getOuterOrMapHeight(x, y - 1));
        emitOuterWall(x, y + 1, x + 1, y + 1, h, getOuterOrMapHeight(x, y + 1));
      }
    }

    // 3. Faldón lejano grueso (4×4 tiles hasta HORIZON_OUTER_MARGIN) para garantizar cero vacío en cualquier zoom/pantalla
    const farMinX = -HORIZON_OUTER_MARGIN;
    const farMaxX = map.width + HORIZON_OUTER_MARGIN;
    const farMinY = -HORIZON_OUTER_MARGIN;
    const farMaxY = map.height + HORIZON_OUTER_MARGIN;

    for (let y = farMinY; y < farMaxY; y += HORIZON_COARSE_STEP) {
      for (let x = farMinX; x < farMaxX; x += HORIZON_COARSE_STEP) {
        const cx = x + HORIZON_COARSE_STEP * 0.5;
        const cz = y + HORIZON_COARSE_STEP * 0.5;
        if (isTileInsideMapShape(map, Math.floor(cx), Math.floor(cz))) continue;
        const { sample, dist } = findNearestBorder(cx, cz);
        if (dist <= HORIZON_INNER_RING - 1) continue;

        if (sample.isWater) {
          const wy = sample.elev * ELEVATION_STEP_Y + WATER_SURFACE_Y - 0.02;
          pushQuadXZ(
            waterAccum,
            x,
            y,
            x + HORIZON_COARSE_STEP,
            y + HORIZON_COARSE_STEP,
            wy,
            3.0
          );
        } else {
          const ly = sample.elev * ELEVATION_STEP_Y - 0.02;
          pushQuadXZ(
            landAccum,
            x,
            y,
            x + HORIZON_COARSE_STEP,
            y + HORIZON_COARSE_STEP,
            ly,
            3.0
          );
        }
      }
    }

    // Malla de pradera/bosque exterior (misma textura seamless que el valle)
    if (landAccum.positions.length > 0) {
      const landGeo = buildGeometry(landAccum);
      this.ownedGeometries.push(landGeo);
      const grassAsset = getAssetById('terrain-grass-warm');
      const grassTex = this.textureCache.getSeamlessTerrainTexture(
        grassAsset?.spriteUrl ?? './assets/library/terrenos/terrain-grass-warm.png',
        grassAsset?.colorHint ?? '#7c964c'
      );
      const landMat = new THREE.MeshLambertMaterial({
        map: grassTex,
        color: 0xf4f0e8,
      });
      this.ownedMaterials.push(landMat);
      const landMesh = new THREE.Mesh(landGeo, landMat);
      landMesh.receiveShadow = true;
      this.terrainGroup.add(landMesh);
    }

    if (waterAccum.positions.length > 0) {
      const waterGeo = buildGeometry(waterAccum);
      this.ownedGeometries.push(waterGeo);
      const waterAsset = getAssetById('terrain-water-river');
      const waterTex = this.textureCache.getSeamlessTerrainTexture(
        waterAsset?.spriteUrl ?? './assets/library/terrenos/terrain-water-river.png',
        waterAsset?.colorHint ?? '#4e8a94'
      );
      const waterMat = new THREE.MeshLambertMaterial({
        map: waterTex,
        color: 0xffffff,
      });
      this.ownedMaterials.push(waterMat);
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.receiveShadow = true;
      this.terrainGroup.add(waterMesh);
    }

    if (bankAccum.positions.length > 0) {
      const bankGeo = buildGeometry(bankAccum);
      this.ownedGeometries.push(bankGeo);
      const bankMesh = new THREE.Mesh(bankGeo, this.pixelPalette.earthBank);
      bankMesh.receiveShadow = true;
      this.terrainGroup.add(bankMesh);
    }

    if (cliffAccum.positions.length > 0) {
      const cliffGeo = buildGeometry(cliffAccum);
      this.ownedGeometries.push(cliffGeo);
      const cliffMesh = new THREE.Mesh(cliffGeo, this.pixelPalette.cliffRock);
      cliffMesh.receiveShadow = true;
      this.terrainGroup.add(cliffMesh);
    }

    // 4. Bosque denso natural y matorrales rodeando el límite del hexágono (sin ser interactivos ni talables)
    const propStep = 3;
    for (let y = minInnerY + 1; y < maxInnerY - 1; y += propStep) {
      for (let x = minInnerX + 1; x < maxInnerX - 1; x += propStep) {
        const jx = x + Math.floor(hash2d(x, y) * 2);
        const jy = y + Math.floor(hash2d(y + 19, x + 7) * 2);
        if (jx < minInnerX || jx >= maxInnerX || jy < minInnerY || jy >= maxInnerY) continue;
        const idx = (jy - minInnerY) * innerW + (jx - minInnerX);
        if (!innerHasCell[idx] || innerIsWater[idx]) continue;

        const d = innerDist[idx];
        if (d < 1.1 || d > HORIZON_INNER_RING - 0.5) continue;

        const r = hash2d(jx * 3.1, jy * 5.7);
        // Más denso pegado al borde del valle (crea una barrera visual creíble) y algo más suelto a lo lejos
        const spawnProb = d < 6.5 ? 0.78 : 0.56;
        if (r > spawnProb) continue;

        const isUndergrowth = d < 4.5 && hash2d(jx + 41, jy + 13) < 0.24;
        const assetId = isUndergrowth
          ? BORDER_UNDERGROWTH_IDS[
              Math.floor(hash2d(jx + 71, jy + 23) * BORDER_UNDERGROWTH_IDS.length)
            ]
          : BORDER_TREE_IDS[Math.floor(hash2d(jx + 11, jy + 37) * BORDER_TREE_IDS.length)];

        const asset = getAssetById(assetId);
        if (!asset?.spriteUrl) continue;
        const mat = this.getOrCreateSpriteMaterial(assetId);
        const depthMat = this.getOrCreateDepthMaterial(assetId);
        const heightTiles = asset.heightTiles ?? (isUndergrowth ? 1.2 : 3.2);
        const scaleJitter = 0.92 + hash2d(jx + 97, jy + 53) * 0.22;
        const h = heightTiles * FORESHORTEN_COMPENSATION * scaleJitter;
        const w = (isUndergrowth ? heightTiles * 1.15 : heightTiles * 0.96) * scaleJitter;
        const flipX = hash2d(jx + 3, jy + 89) > 0.5;

        const mesh = new THREE.Mesh(this.uprightGeometry, mat);
        const baseY = innerSurfY[idx] - (isUndergrowth ? 0.02 : 0.08);
        mesh.position.set(
          jx + 0.5 + (hash2d(jx + 5, jy) - 0.5) * 0.45,
          baseY,
          jy + 0.5 + (hash2d(jx, jy + 5) - 0.5) * 0.45
        );
        mesh.scale.set(flipX ? -w : w, h, 1);
        mesh.rotation.y = FIXED_ISOMETRIC_YAW_RAD;
        // Solo proyectan sombra los árboles cercanos al perímetro jugable (máximo rendimiento WebGL)
        mesh.castShadow = d <= 7.5;
        mesh.receiveShadow = false;
        mesh.customDepthMaterial = depthMat;
        this.propsGroup.add(mesh);
      }
    }
  }

  public dispose(): void {
    this.clearDynamic();
    for (const mat of this.spriteMaterials.values()) {
      mat.dispose();
    }
    this.spriteMaterials.clear();
    for (const mat of this.depthMaterials.values()) {
      mat.dispose();
    }
    this.depthMaterials.clear();
    this.uprightGeometry.dispose();
  }

  private clearDynamic(): void {
    this.terrainGroup.clear();
    this.propsGroup.clear();
    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.length = 0;
  }

  private getOrCreateSpriteMaterial(assetId: string): THREE.MeshLambertMaterial {
    const cached = this.spriteMaterials.get(assetId);
    if (cached) return cached;
    const asset = getAssetById(assetId);
    const tex = asset?.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : undefined;
    const mat = new THREE.MeshLambertMaterial({
      map: tex ?? null,
      color: tex ? 0xf6f2ea : new THREE.Color(asset?.colorHint ?? '#4f7339'),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    this.spriteMaterials.set(assetId, mat);
    return mat;
  }

  private getOrCreateDepthMaterial(assetId: string): THREE.MeshDepthMaterial {
    const cached = this.depthMaterials.get(assetId);
    if (cached) return cached;
    const asset = getAssetById(assetId);
    const tex = asset?.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : undefined;
    const mat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex ?? null,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    this.depthMaterials.set(assetId, mat);
    return mat;
  }
}
