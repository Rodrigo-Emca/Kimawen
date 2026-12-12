import * as THREE from 'three';
import { getAssetById } from '../../assets/library';
import {
  getOppositeCorner,
  type DiagonalTileOverlay,
  type MapDocument,
  type TileSplitCorner,
} from '../../core/map-editor';
import type { PixelMaterialPalette } from './pixel-textures';
import type { EditorTextureCache } from './texture-cache';
import { CORNER_TRIANGLES_LOCAL } from './triangle-geometry';

export const WATER_SURFACE_Y = -0.15;
const LAND_BLOCK_HEIGHT = 0.24;

export function isWaterTerrainId(terrainId: string | null | undefined): boolean {
  return terrainId === 'terrain-water-pond' || terrainId === 'terrain-water-river';
}

/**
 * Escala de repetición en tiles de mundo por cada textura de terreno.
 * Al proyectar UVs continuas en espacio de mundo (2–3 tiles por ciclo),
 * los bordes entre tiles adyacentes desaparecen por completo cuando la Grilla está apagada.
 */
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

function pushTopTriangle(
  acc: MeshAccumulator,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  y: number,
  uvSpan: number
): void {
  acc.positions.push(x0, y, z0, x1, y, z1, x2, y, z2);
  acc.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  acc.uvs.push(x0 / uvSpan, -z0 / uvSpan, x1 / uvSpan, -z1 / uvSpan, x2 / uvSpan, -z2 / uvSpan);
}

function pushBankQuad(
  acc: MeshAccumulator,
  px: number,
  pz: number,
  qx: number,
  qz: number,
  topY: number,
  bottomY: number
): void {
  const ex = qx - px;
  const ez = qz - pz;
  const edgeLen = Math.hypot(ex, ez) || 1;
  // Normal saliente en XZ (derecha del vector CCW p->q)
  const nx = -ez / edgeLen;
  const nz = ex / edgeLen;

  acc.positions.push(
    px,
    topY,
    pz,
    px,
    bottomY,
    pz,
    qx,
    bottomY,
    qz,
    px,
    topY,
    pz,
    qx,
    bottomY,
    qz,
    qx,
    topY,
    qz
  );
  for (let i = 0; i < 6; i += 1) {
    acc.normals.push(nx, 0, nz);
  }
  acc.uvs.push(0, 1, 0, 0, edgeLen, 0, 0, 1, edgeLen, 0, edgeLen, 1);
}

function buildBufferGeometry(acc: MeshAccumulator): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Verifica si un borde cardinal de un tile vecino (N/S/E/W) está ocupado por agua,
 * tomando en cuenta tanto tiles completos como mitades triangulares diagonales.
 */
function neighborEdgeIsWater(
  map: MapDocument,
  diagonalByCell: Map<number, DiagonalTileOverlay>,
  nx: number,
  ny: number,
  sharedEdgeOnNeighbor: 'n' | 's' | 'w' | 'e'
): boolean {
  if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) {
    return true; // Borde exterior del mapa lleva talud
  }

  const idx = ny * map.width + nx;
  const baseTerrain = map.terrainPalette[map.terrainCells[idx]] ?? map.baseTerrainId;
  const diag = diagonalByCell.get(idx);

  if (!diag) {
    return isWaterTerrainId(baseTerrain);
  }

  // Cada esquina diagonal cubre exactamente 2 bordes cardinales del tile
  const cornerCoversEdge = (corner: TileSplitCorner, edge: 'n' | 's' | 'w' | 'e'): boolean => {
    if (corner === 'nw') return edge === 'n' || edge === 'w';
    if (corner === 'ne') return edge === 'n' || edge === 'e';
    if (corner === 'sw') return edge === 's' || edge === 'w';
    return edge === 's' || edge === 'e';
  };

  const edgeTerrain = cornerCoversEdge(diag.corner, sharedEdgeOnNeighbor)
    ? diag.terrainId
    : baseTerrain;
  return isWaterTerrainId(edgeTerrain);
}

/**
 * Renderiza toda la superficie de terrenos del mapa con:
 * - Malla continua agrupada por tipo de terreno con UVs en coordenadas de mundo y
 *   texturas seamless, de modo que al ocultar la Grilla el suelo se ve 100% orgánico
 *   y natural sin marcas de cuadrícula.
 * - Taludes de orilla 3D generados únicamente donde la tierra limita con agua o con el
 *   borde del mapa (incluidas las hipotenusas diagonales a 45°).
 * - Grilla de cuadrados (`G`) y subdivisión triangular (`T`) nítidas solo cuando están activas.
 */
export class TerrainMeshLayer {
  public readonly group = new THREE.Group();

  private readonly textureCache: EditorTextureCache;
  private readonly pixelPalette: PixelMaterialPalette;

  private readonly terrainGroup = new THREE.Group();
  private readonly squareGridGroup = new THREE.Group();
  private readonly triangleGridGroup = new THREE.Group();
  private readonly frameGroup = new THREE.Group();

  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private gridVisible = true;
  private triangleGridVisible = false;

  constructor(textureCache: EditorTextureCache, pixelPalette: PixelMaterialPalette) {
    this.textureCache = textureCache;
    this.pixelPalette = pixelPalette;

    this.group.add(this.frameGroup);
    this.group.add(this.terrainGroup);
    this.group.add(this.squareGridGroup);
    this.group.add(this.triangleGridGroup);
  }

  public rebuild(map: MapDocument): void {
    this.clearDynamicMeshes();
    this.buildSeamlessTerrainMeshes(map);
    this.buildDioramaBase(map.width, map.height);
    this.buildGridLines(map.width, map.height);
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

  private createTerrainMaterial(terrainId: string): THREE.MeshLambertMaterial {
    const asset = getAssetById(terrainId);
    const fallbackColor = asset?.colorHint ?? '#7c964c';
    const texture = asset?.spriteUrl
      ? this.textureCache.getSeamlessTerrainTexture(asset.spriteUrl, fallbackColor)
      : undefined;
    const mat = new THREE.MeshLambertMaterial({
      map: texture ?? null,
      color: texture ? 0xffffff : new THREE.Color(fallbackColor),
    });
    this.ownedMaterials.push(mat);
    return mat;
  }

  private buildSeamlessTerrainMeshes(map: MapDocument): void {
    const diagonalByCell = new Map<number, DiagonalTileOverlay>();
    for (const entry of map.diagonalTiles ?? []) {
      diagonalByCell.set(entry.y * map.width + entry.x, entry);
    }

    const accumByTerrain = new Map<string, MeshAccumulator>();
    const bankAccum = createAccumulator();

    const getAccum = (terrainId: string): MeshAccumulator => {
      const existing = accumByTerrain.get(terrainId);
      if (existing) return existing;
      const created = createAccumulator();
      accumByTerrain.set(terrainId, created);
      return created;
    };

    const addHalfTriangle = (
      x: number,
      y: number,
      corner: TileSplitCorner,
      terrainId: string,
      oppositeIsWater: boolean
    ): void => {
      const water = isWaterTerrainId(terrainId);
      const topY = water ? WATER_SURFACE_Y : 0;
      const acc = getAccum(terrainId);
      const uvSpan = getWorldUvSpan(terrainId);

      const [a, b, c] = CORNER_TRIANGLES_LOCAL[corner];
      const ax = x + a[0];
      const az = y + a[1];
      const bx = x + b[0];
      const bz = y + b[1];
      const cx = x + c[0];
      const cz = y + c[1];

      pushTopTriangle(acc, ax, az, bx, bz, cx, cz, topY, uvSpan);

      if (water) return;

      // Talud diagonal en la hipotenusa (arista b -> c) solo si la mitad opuesta es agua
      if (oppositeIsWater) {
        pushBankQuad(bankAccum, bx, bz, cx, cz, 0, -LAND_BLOCK_HEIGHT);
      }

      // Taludes en los dos catetos cardinales solo si el vecino correspondiente es agua o borde
      if (corner === 'nw') {
        if (neighborEdgeIsWater(map, diagonalByCell, x - 1, y, 'e')) {
          pushBankQuad(bankAccum, x, y, x, y + 1, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x, y - 1, 's')) {
          pushBankQuad(bankAccum, x + 1, y, x, y, 0, -LAND_BLOCK_HEIGHT);
        }
      } else if (corner === 'se') {
        if (neighborEdgeIsWater(map, diagonalByCell, x + 1, y, 'w')) {
          pushBankQuad(bankAccum, x + 1, y + 1, x + 1, y, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x, y + 1, 'n')) {
          pushBankQuad(bankAccum, x, y + 1, x + 1, y + 1, 0, -LAND_BLOCK_HEIGHT);
        }
      } else if (corner === 'ne') {
        if (neighborEdgeIsWater(map, diagonalByCell, x, y - 1, 's')) {
          pushBankQuad(bankAccum, x + 1, y, x, y, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x + 1, y, 'w')) {
          pushBankQuad(bankAccum, x + 1, y + 1, x + 1, y, 0, -LAND_BLOCK_HEIGHT);
        }
      } else {
        // sw
        if (neighborEdgeIsWater(map, diagonalByCell, x, y + 1, 'n')) {
          pushBankQuad(bankAccum, x, y + 1, x + 1, y + 1, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x - 1, y, 'e')) {
          pushBankQuad(bankAccum, x, y, x, y + 1, 0, -LAND_BLOCK_HEIGHT);
        }
      }
    };

    for (let y = 0; y < map.height; y += 1) {
      for (let x = 0; x < map.width; x += 1) {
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
        const topY = water ? WATER_SURFACE_Y : 0;
        const acc = getAccum(baseTerrainId);
        const uvSpan = getWorldUvSpan(baseTerrainId);

        // Cuadrado completo: dos triángulos CCW vistos desde +Y con UVs continuas de mundo
        pushTopTriangle(acc, x, y, x, y + 1, x + 1, y, topY, uvSpan);
        pushTopTriangle(acc, x + 1, y + 1, x + 1, y, x, y + 1, topY, uvSpan);

        if (water) continue;

        // Emitimos taludes laterales SOLO donde este tile de tierra toca agua o borde del mapa
        if (neighborEdgeIsWater(map, diagonalByCell, x - 1, y, 'e')) {
          pushBankQuad(bankAccum, x, y, x, y + 1, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x + 1, y, 'w')) {
          pushBankQuad(bankAccum, x + 1, y + 1, x + 1, y, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x, y - 1, 's')) {
          pushBankQuad(bankAccum, x + 1, y, x, y, 0, -LAND_BLOCK_HEIGHT);
        }
        if (neighborEdgeIsWater(map, diagonalByCell, x, y + 1, 'n')) {
          pushBankQuad(bankAccum, x, y + 1, x + 1, y + 1, 0, -LAND_BLOCK_HEIGHT);
        }
      }
    }

    // Construimos 1 solo Mesh continuo por cada tipo de terreno
    for (const [terrainId, acc] of accumByTerrain.entries()) {
      if (acc.positions.length === 0) continue;
      const geo = buildBufferGeometry(acc);
      this.ownedGeometries.push(geo);
      const mat = this.createTerrainMaterial(terrainId);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.terrainGroup.add(mesh);
    }

    // 1 solo Mesh para todos los taludes de orillas y bordes
    if (bankAccum.positions.length > 0) {
      const bankGeo = buildBufferGeometry(bankAccum);
      this.ownedGeometries.push(bankGeo);
      const bankMesh = new THREE.Mesh(bankGeo, this.pixelPalette.earthBank);
      bankMesh.receiveShadow = true;
      this.terrainGroup.add(bankMesh);
    }
  }

  private buildDioramaBase(width: number, height: number): void {
    const thickness = 1.65;
    const baseGeo = new THREE.BoxGeometry(width + 0.36, thickness, height + 0.36);
    const baseMat = new THREE.MeshLambertMaterial({ color: 0x3b2a21 });
    this.ownedGeometries.push(baseGeo);
    this.ownedMaterials.push(baseMat);

    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set(width / 2, -LAND_BLOCK_HEIGHT - thickness / 2, height / 2);
    baseMesh.receiveShadow = true;
    this.frameGroup.add(baseMesh);

    const borderPoints = [
      new THREE.Vector3(0, 0.015, 0),
      new THREE.Vector3(width, 0.015, 0),
      new THREE.Vector3(width, 0.015, height),
      new THREE.Vector3(0, 0.015, height),
      new THREE.Vector3(0, 0.015, 0),
    ];
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPoints);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0xf3c784,
      transparent: true,
      opacity: 0.45,
    });
    this.ownedGeometries.push(borderGeo);
    this.ownedMaterials.push(borderMat);
    this.frameGroup.add(new THREE.Line(borderGeo, borderMat));
  }

  private buildGridLines(width: number, height: number): void {
    const minorPositions: number[] = [];
    const majorPositions: number[] = [];
    const y = 0.01;

    for (let x = 0; x <= width; x += 1) {
      const target = x % 8 === 0 ? majorPositions : minorPositions;
      target.push(x, y, 0, x, y, height);
    }

    for (let z = 0; z <= height; z += 1) {
      const target = z % 8 === 0 ? majorPositions : minorPositions;
      target.push(0, y, z, width, y, z);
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

    // Subdivisión diagonal en triángulos (diagonales continuas a 45° a lo largo del mapa)
    const diagPositions: number[] = [];
    const dy = 0.011;

    for (let k = -(height - 1); k <= width - 1; k += 1) {
      const x1 = Math.max(0, k);
      const z1 = x1 - k;
      const x2 = Math.min(width, height + k);
      const z2 = x2 - k;
      diagPositions.push(x1, dy, z1, x2, dy, z2);
    }

    for (let s = 1; s <= width + height - 1; s += 1) {
      const x1 = Math.max(0, s - height);
      const z1 = s - x1;
      const x2 = Math.min(width, s);
      const z2 = s - x2;
      diagPositions.push(x1, dy, z1, x2, dy, z2);
    }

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
  }
}
