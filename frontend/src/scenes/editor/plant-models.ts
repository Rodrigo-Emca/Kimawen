import * as THREE from 'three';
import type { PixelMaterialPalette } from './pixel-textures';

export const PLANT_3D_IDS = [
  'plant-bush-lush',
  'plant-bush-flowers',
  'plant-bush-berries',
  'plant-reeds',
  'plant-lilypad',
  'plant-wildflowers',
  'farm-sprouts',
] as const;

function enableShadows(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function createBaseBushCluster(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();
  const puffs: Array<{ x: number; y: number; z: number; r: number; sy: number }> = [
    { x: 0, y: 0.29, z: 0, r: 0.34, sy: 0.86 },
    { x: 0.22, y: 0.21, z: 0.12, r: 0.25, sy: 0.82 },
    { x: -0.22, y: 0.22, z: -0.1, r: 0.26, sy: 0.84 },
    { x: 0.08, y: 0.2, z: -0.22, r: 0.23, sy: 0.82 },
    { x: -0.1, y: 0.19, z: 0.22, r: 0.22, sy: 0.8 },
  ];

  for (let i = 0; i < puffs.length; i += 1) {
    const p = puffs[i];
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(p.r, 1), palette.bushLeaf);
    mesh.scale.set(1.04, p.sy, 1.0);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.y = i * 1.1;
    group.add(mesh);
  }

  return group;
}

function buildBushLush(palette: PixelMaterialPalette): THREE.Group {
  const group = createBaseBushCluster(palette);
  enableShadows(group);
  return group;
}

function buildBushFlowers(palette: PixelMaterialPalette): THREE.Group {
  const group = createBaseBushCluster(palette);
  const blossoms: Array<{ x: number; y: number; z: number; warm: boolean }> = [
    { x: 0.1, y: 0.54, z: 0.12, warm: false },
    { x: -0.18, y: 0.44, z: 0.16, warm: true },
    { x: 0.28, y: 0.36, z: -0.05, warm: false },
    { x: -0.24, y: 0.38, z: -0.18, warm: false },
    { x: 0.04, y: 0.43, z: -0.28, warm: true },
    { x: -0.06, y: 0.32, z: 0.34, warm: false },
    { x: 0.22, y: 0.31, z: 0.26, warm: true },
  ];

  for (const b of blossoms) {
    const petalMat = b.warm ? palette.flowerPeach : palette.flowerCream;
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), petalMat);
    bloom.scale.set(1.15, 0.72, 1.15);
    bloom.position.set(b.x, b.y, b.z);
    group.add(bloom);

    const center = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), palette.flowerGold);
    center.position.set(b.x, b.y + 0.032, b.z);
    group.add(center);
  }

  enableShadows(group);
  return group;
}

function buildBushBerries(palette: PixelMaterialPalette): THREE.Group {
  const group = createBaseBushCluster(palette);
  const berries: Array<[number, number, number]> = [
    [0.14, 0.48, 0.18],
    [0.24, 0.42, 0.12],
    [-0.2, 0.42, 0.14],
    [-0.12, 0.36, 0.26],
    [0.28, 0.28, -0.06],
    [0.06, 0.42, -0.26],
    [-0.26, 0.34, -0.16],
    [-0.04, 0.54, -0.04],
    [0.18, 0.26, 0.26],
  ];

  for (const [x, y, z] of berries) {
    const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.056, 0), palette.berryRed);
    berry.position.set(x, y, z);
    group.add(berry);
  }

  enableShadows(group);
  return group;
}

function buildReeds(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  const stalks: Array<{
    x: number;
    z: number;
    h: number;
    rx: number;
    rz: number;
    cattail: boolean;
  }> = [
    { x: -0.14, z: -0.08, h: 0.92, rx: -0.1, rz: 0.12, cattail: true },
    { x: 0.12, z: 0.1, h: 0.84, rx: 0.12, rz: -0.14, cattail: true },
    { x: -0.02, z: 0.18, h: 0.76, rx: 0.16, rz: 0.04, cattail: true },
    { x: 0.18, z: -0.14, h: 0.88, rx: -0.14, rz: -0.1, cattail: true },
    { x: -0.22, z: 0.1, h: 0.64, rx: 0.1, rz: 0.22, cattail: false },
    { x: 0.04, z: -0.2, h: 0.68, rx: -0.22, rz: -0.05, cattail: false },
    { x: 0.24, z: 0.02, h: 0.58, rx: 0.04, rz: -0.24, cattail: false },
  ];

  for (const s of stalks) {
    const pivot = new THREE.Group();
    pivot.position.set(s.x, -0.02, s.z);
    pivot.rotation.set(s.rx, 0, s.rz);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, s.h, 5), palette.stemGreen);
    stem.position.y = s.h / 2;
    pivot.add(stem);

    if (s.cattail) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 6), palette.reedHead);
      head.position.y = s.h - 0.16;
      pivot.add(head);

      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 0.12, 5), palette.stemGreen);
      tip.position.y = s.h + 0.02;
      pivot.add(tip);
    }

    group.add(pivot);
  }

  // Pequeña mata verde en la base de los juncos
  const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), palette.bushLeaf);
  tuft.scale.set(1.2, 0.42, 1.15);
  tuft.position.y = 0.06;
  group.add(tuft);

  enableShadows(group);
  return group;
}

function buildWildflowers(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // Briznas de hierba silvestre en abanico
  const blades: Array<[number, number, number, number]> = [
    [-0.18, -0.1, 0.34, 0.2],
    [-0.08, 0.16, 0.3, 1.1],
    [0.14, 0.12, 0.32, 2.2],
    [0.18, -0.14, 0.28, 3.4],
    [0.02, -0.18, 0.34, 4.6],
    [-0.14, 0.04, 0.26, 5.5],
  ];

  for (const [x, z, h, rotY] of blades) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.06, h, 4), palette.sproutLeaf);
    blade.position.set(x, h / 2 - 0.02, z);
    blade.rotation.set(0.22, rotY, 0.12);
    group.add(blade);
  }

  // Flores silvestres cálidas (crema, dorado y durazno)
  const flowers: Array<{ x: number; z: number; h: number; kind: 0 | 1 | 2 }> = [
    { x: -0.16, z: 0.12, h: 0.42, kind: 0 },
    { x: 0.16, z: -0.06, h: 0.46, kind: 1 },
    { x: -0.02, z: -0.14, h: 0.38, kind: 2 },
    { x: 0.08, z: 0.18, h: 0.36, kind: 0 },
    { x: -0.14, z: -0.14, h: 0.4, kind: 1 },
  ];

  for (const f of flowers) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, f.h, 5), palette.stemGreen);
    stem.position.set(f.x, f.h / 2, f.z);
    group.add(stem);

    const mat =
      f.kind === 0 ? palette.flowerCream : f.kind === 1 ? palette.flowerGold : palette.flowerPeach;
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 0), mat);
    head.scale.set(1.2, 0.65, 1.2);
    head.position.set(f.x, f.h + 0.02, f.z);
    group.add(head);
  }

  enableShadows(group);
  return group;
}

function buildFarmSprouts(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // 3 brotes tiernos alineados en surco sobre la tierra arada
  const spots: Array<[number, number]> = [
    [-0.25, -0.16],
    [0.02, 0.14],
    [0.26, -0.12],
  ];

  for (let i = 0; i < spots.length; i += 1) {
    const [sx, sz] = spots[i];
    const plant = new THREE.Group();
    plant.position.set(sx, 0, sz);
    plant.rotation.y = i * 0.85;

    // Pequeño montículo de tierra + tallo tierno
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.06, 6), palette.woodDark);
    mound.position.y = 0.03;
    plant.add(mound);

    // 4 hojitas arqueadas hacia afuera
    for (let leafIdx = 0; leafIdx < 4; leafIdx += 1) {
      const angle = (leafIdx * Math.PI) / 2 + 0.35;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.19), palette.sproutLeaf);
      leaf.position.set(Math.cos(angle) * 0.09, 0.16 + (leafIdx % 2) * 0.03, Math.sin(angle) * 0.09);
      leaf.rotation.set(0.42, -angle + Math.PI / 2, 0);
      plant.add(leaf);
    }

    group.add(plant);
  }

  enableShadows(group);
  return group;
}

function buildLilypad(palette: PixelMaterialPalette): THREE.Group {
  const group = new THREE.Group();

  // 3 hojas de nenúfar 3D con la muesca clásica (thetaLength < 2π) flotando sobre el agua
  const pads: Array<{ x: number; z: number; r: number; rotY: number; light: boolean }> = [
    { x: -0.1, z: -0.06, r: 0.25, rotY: 0.4, light: false },
    { x: 0.2, z: 0.12, r: 0.19, rotY: 2.3, light: true },
    { x: -0.14, z: 0.24, r: 0.14, rotY: 4.4, light: false },
  ];

  for (const pad of pads) {
    const geo = new THREE.CylinderGeometry(
      pad.r,
      pad.r * 0.94,
      0.032,
      14,
      1,
      false,
      0.28,
      Math.PI * 2 - 0.52
    );
    const mesh = new THREE.Mesh(geo, pad.light ? palette.sproutLeaf : palette.bushLeaf);
    mesh.position.set(pad.x, 0.018, pad.z);
    mesh.rotation.y = pad.rotY;
    group.add(mesh);
  }

  // Flor de loto cálida 3D reposando sobre la hoja principal
  const flower = new THREE.Group();
  flower.position.set(-0.08, 0.04, -0.05);
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    const petal = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.11, 4),
      i % 2 === 0 ? palette.flowerCream : palette.flowerPeach
    );
    petal.position.set(Math.cos(angle) * 0.045, 0.04, Math.sin(angle) * 0.045);
    petal.rotation.set(0.65, -angle + Math.PI / 2, 0);
    flower.add(petal);
  }
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.038, 0), palette.flowerGold);
  core.position.y = 0.045;
  flower.add(core);
  group.add(flower);

  enableShadows(group);
  return group;
}

export function buildPlantModel(
  assetId: string,
  palette: PixelMaterialPalette
): THREE.Group | null {
  switch (assetId) {
    case 'plant-bush-lush':
      return buildBushLush(palette);
    case 'plant-bush-flowers':
      return buildBushFlowers(palette);
    case 'plant-bush-berries':
      return buildBushBerries(palette);
    case 'plant-reeds':
      return buildReeds(palette);
    case 'plant-lilypad':
      return buildLilypad(palette);
    case 'plant-wildflowers':
      return buildWildflowers(palette);
    case 'farm-sprouts':
      return buildFarmSprouts(palette);
    default:
      return null;
  }
}
