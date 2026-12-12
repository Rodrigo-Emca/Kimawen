import * as THREE from 'three';
import type { PixelMaterialPalette } from './pixel-textures';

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

/**
 * Construye una cabaña rural 3D (footprint 4×3) en estilo HD-2D Soft Pixel Art,
 * anclada al piso con cimiento de piedra, porche, paredes de madera, ventanas cálidas,
 * techo a dos aguas desgastado con musgo y chimenea de piedra.
 */
export function buildRuinedCabinModel(
  palette: PixelMaterialPalette,
  variant: 'A' | 'B'
): THREE.Group {
  const root = new THREE.Group();
  const wallMat = variant === 'A' ? palette.woodPlanks : palette.woodWarm;
  const roofMat = variant === 'A' ? palette.roofMossy : palette.roofWarm;

  // 1. Cimiento de piedra anclado firmemente al terreno
  addBox(root, 3.55, 0.34, 2.28, palette.stoneFoundation, 0, 0.17, -0.2);

  // 2. Cuerpo principal de paredes de tablones
  addBox(root, 3.3, 1.42, 2.04, wallMat, 0, 1.05, -0.2);

  // Vigas esquineras oscuras (dan marco visual cálido desde cualquier ángulo 360°)
  for (const sx of [-1.64, 1.64]) {
    for (const sz of [-1.2, 0.8]) {
      addBox(root, 0.16, 1.48, 0.16, palette.woodDark, sx, 1.06, sz);
    }
  }

  // 3. Porche frontal de madera (+Z) y escalones de acceso
  addBox(root, 3.45, 0.16, 0.72, palette.woodWarm, 0, 0.24, 1.06);
  addBox(root, 1.05, 0.12, 0.26, palette.woodDark, -0.45, 0.1, 1.42);
  // Pilotes del porche
  for (const px of [-1.58, -0.95, 0.12, 1.58]) {
    addBox(root, 0.12, 0.24, 0.12, palette.woodDark, px, 0.12, 1.34);
  }
  // Columnas que sostienen el alero del porche (una ligeramente inclinada por desgaste)
  addBox(root, 0.13, 1.45, 0.13, palette.woodDark, -1.56, 1.03, 1.32);
  addBox(root, 0.13, 1.45, 0.13, palette.woodDark, 1.56, 1.03, 1.32, 0, 0, variant === 'A' ? -0.07 : 0.04);
  addBox(root, 0.12, 1.45, 0.12, palette.woodDark, 0.18, 1.03, 1.32);

  // Baranda frontal del porche (un tramo caído para sugerir reconstrucción)
  addBox(root, 1.32, 0.1, 0.08, palette.woodPlanks, 0.88, 0.68, 1.32);
  addBox(root, 1.32, 0.08, 0.08, palette.woodPlanks, 0.88, 0.45, 1.32);
  if (variant === 'B') {
    addBox(root, 0.56, 0.1, 0.08, palette.woodPlanks, -1.26, 0.68, 1.32, 0, 0, 0.16);
  }

  // 4. Puerta frontal y ventanas cálidas en los 4 costados
  addBox(root, 0.64, 1.12, 0.08, palette.cabinDoor, -0.45, 0.88, 0.83);
  addBox(root, 0.62, 0.56, 0.08, palette.cabinWindow, 0.78, 1.12, 0.83);
  addBox(root, 0.64, 0.56, 0.08, palette.cabinWindow, -0.65, 1.12, -1.23);
  addBox(root, 0.64, 0.56, 0.08, palette.cabinWindow, 0.65, 1.12, -1.23);
  addBox(root, 0.08, 0.56, 0.62, palette.cabinWindow, -1.66, 1.12, -0.2);
  addBox(root, 0.08, 0.56, 0.62, palette.cabinWindow, 1.66, 1.12, -0.2);

  // 5. Hastiales triangulares (cierran los costados del techo a dos aguas)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.02, 0);
  gableShape.lineTo(1.02, 0);
  gableShape.lineTo(0, 1.05);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 3.28,
    bevelEnabled: false,
  });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-1.64, 1.75, -0.2);
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  root.add(gableMesh);

  // 6. Techo a dos aguas con aleros pronunciados (cubre también el porche frontal)
  const roofSlopeAngle = 0.68; // ~39° cálido y acogedor
  // Caída trasera (-Z)
  addBox(root, 3.86, 0.16, 1.76, roofMat, 0, 2.28, -0.92, -roofSlopeAngle, 0, 0);
  // Caída delantera (+Z, más larga para cubrir el porche)
  addBox(root, 3.86, 0.16, 2.22, roofMat, 0, 2.13, 0.66, roofSlopeAngle, 0, 0);
  // Cumbrera central de madera oscura
  addBox(root, 3.94, 0.18, 0.2, palette.woodDark, 0, 2.83, -0.2);

  // Detalle "en mal estado": teja/tablón desacomodado + parches de musgo sobre el techo
  addBox(root, 0.58, 0.09, 0.42, palette.mossAccent, -0.95, 2.48, 0.28, roofSlopeAngle, 0.08, 0);
  addBox(root, 0.48, 0.08, 0.34, palette.mossAccent, 0.65, 2.52, -0.62, -roofSlopeAngle, -0.1, 0);
  addBox(root, 0.52, 0.07, 0.24, palette.woodDark, -0.2, 2.26, 0.68, roofSlopeAngle + 0.08, 0.18, 0.06);

  // 7. Chimenea de piedra con remate superior
  const chimneyX = variant === 'A' ? 1.24 : -1.24;
  const chimneyHeight = variant === 'A' ? 2.85 : 3.25;
  addBox(
    root,
    0.58,
    chimneyHeight,
    0.58,
    palette.stoneMossy,
    chimneyX,
    chimneyHeight / 2,
    -0.86
  );
  addBox(root, 0.68, 0.14, 0.68, palette.stoneFoundation, chimneyX, chimneyHeight + 0.05, -0.86);

  enableShadows(root);
  return root;
}
