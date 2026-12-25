import * as THREE from 'three';
import { buildRuinedCabinModel } from './cabin-model';
import type { PixelMaterialPalette } from './pixel-textures';
import { buildPlantModel, PLANT_3D_IDS } from './plant-models';

export const SUPPORTED_STRUCTURE_IDS = [
  'struct-cabin-ruined',
  'struct-cabin-ruined-alt',
  'struct-chest-wood-mossy',
  'dock-fishing',
  'dock-trade',
  'bridge-wood',
  'bridge-wood-broken',
  'struct-fence-wood',
  'struct-fence-broken',
  'res-crate-wood',
  'res-rock-mossy',
  'res-log-mossy',
  'res-stump',
  'struct-plot-stake',
  ...PLANT_3D_IDS,
] as const;

const SUPPORTED_SET = new Set<string>(SUPPORTED_STRUCTURE_IDS);

export function hasStructureModel(assetId: string): boolean {
  return SUPPORTED_SET.has(assetId);
}

function enableShadows(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, rotZ);
  parent.add(mesh);
  return mesh;
}

function buildFishingDock(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // 4 pilotes clavados profundamente en el agua (y = -0.45 hasta sobresalir arriba)
  for (const px of [-0.82, 0.82]) {
    for (const pz of [-0.82, 0.82]) {
      const tall = pz > 0 ? 0.88 : 0.64;
      addBox(group, 0.16, tall, 0.16, palette.woodDark, px, -0.42 + tall / 2, pz);
    }
  }

  // Vigas laterales debajo del tablero
  addBox(group, 0.14, 0.1, 1.88, palette.woodDark, -0.78, 0.01, 0);
  addBox(group, 0.14, 0.1, 1.88, palette.woodDark, 0.78, 0.01, 0);

  // Tablones individuales con leve separación para dejar ver el agua debajo
  for (let i = 0; i < 7; i += 1) {
    const z = -0.84 + i * 0.28;
    const mat = i % 2 === 0 ? palette.woodPlanks : palette.woodWarm;
    addBox(group, 1.86, 0.08, 0.24, mat, 0, 0.09, z);
  }

  enableShadows(group);
  return group;
}

function buildTradeDock(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // 6 pilotes resistentes para plataforma comercial 3×2
  for (const px of [-1.28, 0, 1.28]) {
    for (const pz of [-0.82, 0.82]) {
      const h = pz > 0 ? 0.96 : 0.74;
      addBox(group, 0.18, h, 0.18, palette.woodDark, px, -0.44 + h / 2, pz);
    }
  }

  // Estructura de vigas inferiores
  addBox(group, 2.84, 0.12, 0.16, palette.woodDark, 0, 0.02, -0.76);
  addBox(group, 2.84, 0.12, 0.16, palette.woodDark, 0, 0.02, 0.76);

  // Cubierta de tablones transversales
  for (let i = 0; i < 10; i += 1) {
    const x = -1.3 + i * 0.288;
    const mat = i % 2 === 0 ? palette.woodWarm : palette.woodPlanks;
    addBox(group, 0.25, 0.1, 1.88, mat, x, 0.12, 0);
  }

  // Borde de carga lateral y bolardos de amarre
  addBox(group, 2.9, 0.12, 0.12, palette.woodDark, 0, 0.22, -0.9);
  for (const bx of [-1.26, 1.26]) {
    const bollard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.3, 8),
      palette.woodDark
    );
    bollard.position.set(bx, 0.3, 0.78);
    group.add(bollard);
  }

  enableShadows(group);
  return group;
}

function buildWoodBridge(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // Tablones suavemente arqueados sobre el arroyo (footprint 2×1) — altura calibrada debajo de DECK_ELEVATION (0.24)
  // para que el personaje camine encima sin recortarse mientras pasa entre la baranda trasera y la delantera.
  const plankCount = 7;
  for (let i = 0; i < plankCount; i += 1) {
    const t = i / (plankCount - 1); // 0..1
    const x = -0.96 + t * 1.92;
    const arch = Math.sin(t * Math.PI);
    const y = 0.06 + arch * 0.13;
    const slope = Math.cos(t * Math.PI) * 0.18;
    const mat = i % 2 === 0 ? palette.woodWarm : palette.woodPlanks;
    addBox(group, 0.28, 0.08, 0.94, mat, x, y, 0, 0, 0, slope);
  }

  // Barandas y postes en ambos lados del puente
  for (const sz of [-0.43, 0.43]) {
    addBox(group, 0.1, 0.56, 0.1, palette.woodDark, -0.92, 0.28, sz);
    addBox(group, 0.1, 0.66, 0.1, palette.woodDark, 0, 0.44, sz);
    addBox(group, 0.1, 0.56, 0.1, palette.woodDark, 0.92, 0.28, sz);

    addBox(group, 1.0, 0.09, 0.08, palette.woodPlanks, -0.46, 0.64, sz, 0, 0, 0.2);
    addBox(group, 1.0, 0.09, 0.08, palette.woodPlanks, 0.46, 0.64, sz, 0, 0, -0.2);
  }

  enableShadows(group);
  return group;
}

function buildBrokenWoodBridge(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // Dos extremos rotos de puente 4×2 sobre el río ancho con hueco central infranqueable
  // Extremo oeste (x = -1.9 .. -0.65)
  for (let i = 0; i < 4; i += 1) {
    const x = -1.78 + i * 0.34;
    const mat = i % 2 === 0 ? palette.woodWarm : palette.woodPlanks;
    const tilt = i === 3 ? -0.22 : 0.04;
    addBox(group, 0.3, 0.09, 1.56, mat, x, 0.14 - (i === 3 ? 0.05 : 0), 0, 0, i === 3 ? 0.12 : 0, tilt);
  }
  // Extremo este (x = +0.65 .. +1.9)
  for (let i = 0; i < 4; i += 1) {
    const x = 0.76 + i * 0.34;
    const mat = i % 2 === 0 ? palette.woodPlanks : palette.woodWarm;
    const tilt = i === 0 ? 0.24 : -0.04;
    addBox(group, 0.3, 0.09, 1.56, mat, x, 0.14 - (i === 0 ? 0.06 : 0), 0, 0, i === 0 ? -0.14 : 0, tilt);
  }

  // Pilotes y barandas rotas en ambos extremos
  for (const sz of [-0.74, 0.74]) {
    addBox(group, 0.14, 1.05, 0.14, palette.woodDark, -1.82, 0.12, sz);
    addBox(group, 0.14, 0.92, 0.14, palette.woodDark, -0.78, 0.04, sz, 0, 0, -0.14);
    addBox(group, 0.14, 0.9, 0.14, palette.woodDark, 0.82, 0.04, sz, 0, 0, 0.16);
    addBox(group, 0.14, 1.05, 0.14, palette.woodDark, 1.82, 0.12, sz);

    addBox(group, 1.15, 0.09, 0.08, palette.woodPlanks, -1.3, 0.56, sz, 0, 0, -0.06);
    addBox(group, 1.1, 0.09, 0.08, palette.woodPlanks, 1.32, 0.55, sz, 0, 0, 0.08);
  }

  // Tablones caídos flotando en el centro del río
  addBox(group, 0.58, 0.06, 0.22, palette.woodDark, -0.12, -0.18, 0.24, 0.06, 0.45, 0.05);
  addBox(group, 0.46, 0.06, 0.2, palette.woodWarm, 0.22, -0.19, -0.28, -0.04, -0.62, -0.04);

  enableShadows(group);
  return group;
}

function buildFence(palette: PixelMaterialPalette, broken: boolean): THREE.Group {
  const group = new THREE.Group();

  if (!broken) {
    addBox(group, 0.14, 0.76, 0.14, palette.woodDark, -0.4, 0.36, 0);
    addBox(group, 0.14, 0.76, 0.14, palette.woodDark, 0.4, 0.36, 0);
    addBox(group, 1.0, 0.11, 0.07, palette.woodPlanks, 0, 0.56, 0);
    addBox(group, 1.0, 0.11, 0.07, palette.woodWarm, 0, 0.28, 0);
  } else {
    addBox(group, 0.14, 0.72, 0.14, palette.woodDark, -0.4, 0.34, 0, 0, 0, 0.06);
    addBox(group, 0.14, 0.64, 0.14, palette.woodDark, 0.38, 0.28, 0.05, 0.12, 0, -0.28);
    addBox(group, 0.66, 0.1, 0.07, palette.woodPlanks, -0.1, 0.44, 0, 0, 0, -0.24);
    addBox(group, 0.52, 0.1, 0.07, palette.woodWarm, 0.14, 0.14, 0.08, 0.2, 0.18, 0.26);
  }

  enableShadows(group);
  return group;
}

function buildWoodCrate(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();
  addBox(group, 0.68, 0.68, 0.68, palette.crate, 0, 0.34, 0);
  // Tapa superior ligeramente realzada
  addBox(group, 0.72, 0.06, 0.72, palette.woodDark, 0, 0.69, 0);
  enableShadows(group);
  return group;
}

function buildMossyWoodChest(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // Cuerpo principal de tablones de cedro (2x1 tiles: ancho 1.66, profundidad 0.78)
  addBox(group, 1.64, 0.52, 0.76, palette.woodPlanks, 0, 0.27, 0);
  // Zócalo oscuro en la base
  addBox(group, 1.68, 0.07, 0.8, palette.woodDark, 0, 0.035, 0);

  // Tapa abovedada en 2 niveles para simular arco suave HD-2D
  addBox(group, 1.7, 0.16, 0.82, palette.woodWarm, 0, 0.61, 0);
  addBox(group, 1.66, 0.12, 0.6, palette.woodWarm, 0, 0.74, 0);
  addBox(group, 1.64, 0.06, 0.34, palette.woodPlanks, 0, 0.82, 0);

  // Flejes de hierro forjado rodeando la tapa y costados
  for (const bx of [-0.78, -0.26, 0.26, 0.78]) {
    addBox(group, 0.08, 0.56, 0.8, palette.ironForged, bx, 0.29, 0);
    addBox(group, 0.09, 0.19, 0.85, palette.ironForged, bx, 0.62, 0);
    addBox(group, 0.09, 0.14, 0.63, palette.ironForged, bx, 0.75, 0);
    addBox(group, 0.09, 0.07, 0.37, palette.ironForged, bx, 0.83, 0);
  }

  // Esquineros inferiores de hierro y cerradura frontal central (+Z)
  addBox(group, 0.16, 0.24, 0.07, palette.ironForged, 0, 0.5, 0.42);
  addBox(group, 0.1, 0.14, 0.06, palette.woodDark, 0, 0.46, 0.445);

  // Parches orgánicos de musgo verde oliva sobre esquina superior y borde inferior frontal
  addBox(group, 0.34, 0.07, 0.24, palette.mossAccent, 0.54, 0.79, -0.1, 0.08, -0.12, -0.05);
  addBox(group, 0.22, 0.06, 0.16, palette.mossAccent, 0.62, 0.69, 0.26, 0.15, 0.1, 0);
  addBox(group, 0.32, 0.08, 0.09, palette.mossAccent, -0.36, 0.09, 0.39, 0, 0.05, 0.06);
  addBox(group, 0.26, 0.07, 0.08, palette.mossAccent, 0.42, 0.11, 0.39, 0, -0.04, -0.04);

  enableShadows(group);
  return group;
}

function buildMossyRock(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), palette.stoneMossy);
  mainRock.scale.set(1.12, 0.78, 0.96);
  mainRock.position.set(-0.04, 0.26, 0.02);
  mainRock.rotation.set(0.3, 0.5, 0.1);
  group.add(mainRock);

  const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), palette.stoneFoundation);
  sideRock.scale.set(1.05, 0.75, 0.95);
  sideRock.position.set(0.3, 0.14, 0.18);
  sideRock.rotation.set(0.1, 1.2, 0.2);
  group.add(sideRock);

  const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), palette.mossAccent);
  mossCap.scale.set(1.1, 0.42, 0.95);
  mossCap.position.set(-0.06, 0.52, -0.02);
  group.add(mossCap);

  enableShadows(group);
  return group;
}

function buildMossyLog(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.26, 1.66, 9);
  trunkGeo.rotateZ(Math.PI / 2);
  const trunk = new THREE.Mesh(trunkGeo, [palette.bark, palette.woodRings, palette.woodRings]);
  trunk.position.set(0, 0.22, 0);
  trunk.rotation.y = 0.06;
  group.add(trunk);

  // Pequeña rama cortada + parches de musgo
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.34, 7), palette.bark);
  branch.position.set(0.32, 0.38, -0.14);
  branch.rotation.set(-0.5, 0, -0.45);
  group.add(branch);

  addBox(group, 0.42, 0.1, 0.26, palette.mossAccent, -0.26, 0.43, 0.02, 0, 0.12, 0);
  addBox(group, 0.32, 0.09, 0.22, palette.mossAccent, 0.36, 0.41, 0.04, 0, -0.15, 0);

  enableShadows(group);
  return group;
}

function buildStump(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.34, 0.44, 9), [
    palette.bark,
    palette.woodRings,
    palette.bark,
  ]);
  stump.position.set(0, 0.22, 0);
  group.add(stump);

  // Raíces ancladas al terreno
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2 + 0.4;
    addBox(
      group,
      0.14,
      0.16,
      0.26,
      palette.bark,
      Math.cos(angle) * 0.28,
      0.08,
      Math.sin(angle) * 0.28,
      0,
      -angle + Math.PI / 2,
      0
    );
  }

  enableShadows(group);
  return group;
}

function buildPlotStake(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.72, 6), palette.woodDark);
  post.position.set(0, 0.36, 0);
  post.rotation.z = 0.05;
  group.add(post);

  // Cinta cálida visible para demarcar zonas de expansión
  addBox(group, 0.16, 0.1, 0.16, palette.clothAccent, 0.01, 0.56, 0);
  addBox(group, 0.24, 0.08, 0.04, palette.clothAccent, 0.15, 0.52, 0.02, 0, 0.2, -0.32);

  enableShadows(group);
  return group;
}

/**
 * Crea el grupo 3D anclado al piso para cualquier recurso con `renderStyle: 'structure'`.
 * En el futuro, si el recurso define `modelUrl` (.glb), aquí se conectará `GLTFLoader`.
 */
export function buildStructureModel(
  assetId: string,
  palette: PixelMaterialPalette
): THREE.Group | null {
  switch (assetId) {
    case 'struct-cabin-ruined':
      return buildRuinedCabinModel(palette, 'A');
    case 'struct-cabin-ruined-alt':
      return buildRuinedCabinModel(palette, 'B');
    case 'struct-chest-wood-mossy':
      return buildMossyWoodChest(palette);
    case 'dock-fishing':
      return buildFishingDock(palette);
    case 'dock-trade':
      return buildTradeDock(palette);
    case 'bridge-wood':
      return buildWoodBridge(palette);
    case 'bridge-wood-broken':
      return buildBrokenWoodBridge(palette);
    case 'struct-fence-wood':
      return buildFence(palette, false);
    case 'struct-fence-broken':
      return buildFence(palette, true);
    case 'res-crate-wood':
      return buildWoodCrate(palette);
    case 'res-rock-mossy':
      return buildMossyRock(palette);
    case 'res-log-mossy':
      return buildMossyLog(palette);
    case 'res-stump':
      return buildStump(palette);
    case 'struct-plot-stake':
      return buildPlotStake(palette);
    default:
      return buildPlantModel(assetId, palette);
  }
}

export function disposeObject3DGeometries(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
    }
  });
}
