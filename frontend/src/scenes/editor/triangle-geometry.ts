import * as THREE from 'three';
import type { TileSplitCorner } from '../../core/map-editor';

type XZPoint = readonly [number, number];

/**
 * Vértices locales [0..1] × [0..1] en sentido antihorario vistos desde +Y (normal hacia arriba)
 * para las 4 mitades triangulares de un tile cuadrado.
 */
export const CORNER_TRIANGLES_LOCAL: Record<TileSplitCorner, readonly [XZPoint, XZPoint, XZPoint]> = {
  nw: [
    [0, 0],
    [0, 1],
    [1, 0],
  ],
  se: [
    [1, 1],
    [1, 0],
    [0, 1],
  ],
  ne: [
    [1, 0],
    [0, 0],
    [1, 1],
  ],
  sw: [
    [0, 1],
    [1, 1],
    [0, 0],
  ],
};

/**
 * Construye un prisma triangular 3D [0..1] × [-height..0] × [0..1] con dos grupos de material:
 * - Grupo 0: cara superior con UVs 1:1 del terreno Soft Pixel Art.
 * - Grupo 1: las 3 paredes laterales (incluida la hipotenusa diagonal) para el talud de orilla.
 */
export function createLandTrianglePrismGeometry(
  corner: TileSplitCorner,
  blockHeight: number
): THREE.BufferGeometry {
  const [a, b, c] = CORNER_TRIANGLES_LOCAL[corner];

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  // Cara superior (3 vértices, grupo 0)
  for (const [x, z] of [a, b, c]) {
    positions.push(x - 0.5, 0, z - 0.5);
    normals.push(0, 1, 0);
    uvs.push(x, 1 - z);
  }

  // 3 paredes laterales (6 triángulos = 18 vértices, grupo 1)
  const edges: Array<[XZPoint, XZPoint]> = [
    [a, b],
    [b, c],
    [c, a],
  ];

  for (const [p, q] of edges) {
    const px = p[0] - 0.5;
    const pz = p[1] - 0.5;
    const qx = q[0] - 0.5;
    const qz = q[1] - 0.5;

    const ex = qx - px;
    const ez = qz - pz;
    const edgeLen = Math.hypot(ex, ez) || 1;
    // Normal saliente en XZ (derecha del vector CCW p->q)
    const nx = -ez / edgeLen;
    const nz = ex / edgeLen;

    const quad: Array<[number, number, number, number, number]> = [
      [px, 0, pz, 0, 1],
      [px, -blockHeight, pz, 0, 0],
      [qx, -blockHeight, qz, edgeLen, 0],
      [px, 0, pz, 0, 1],
      [qx, -blockHeight, qz, edgeLen, 0],
      [qx, 0, qz, edgeLen, 1],
    ];

    for (const [vx, vy, vz, u, v] of quad) {
      positions.push(vx, vy, vz);
      normals.push(nx, 0, nz);
      uvs.push(u, v);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.addGroup(0, 3, 0);
  geo.addGroup(3, 18, 1);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Construye un triángulo horizontal plano [0..1] × [0..1] para mitades de agua en y = 0 local.
 */
export function createWaterTrianglePlaneGeometry(corner: TileSplitCorner): THREE.BufferGeometry {
  const [a, b, c] = CORNER_TRIANGLES_LOCAL[corner];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (const [x, z] of [a, b, c]) {
    positions.push(x - 0.5, 0, z - 0.5);
    normals.push(0, 1, 0);
    uvs.push(x, 1 - z);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  return geo;
}
