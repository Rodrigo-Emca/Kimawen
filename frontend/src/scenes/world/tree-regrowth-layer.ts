import * as THREE from 'three';
import { getAssetById } from '../../assets/library';
import {
  inspectRegrowingObject,
  type RegrowingObjectRuntimeState,
} from '../../core/gameplay';

interface RenderedSaplingNode {
  root: THREE.Group;
  branchGroup: THREE.Group;
}

/**
 * Capa 3D que renderiza el brote vivo (rama tierna con hojas luminosas) surgiendo claramente
 * por encima del tocón talado (`res-stump`, altura 0.44u) cuando un árbol entra en etapa `sapling`.
 */
export class TreeRegrowthRenderLayer {
  public readonly group = new THREE.Group();

  private readonly nodesByUid = new Map<string, RenderedSaplingNode>();
  private readonly stemGeo: THREE.CylinderGeometry;
  private readonly twigGeo: THREE.CylinderGeometry;
  private readonly leafGeo: THREE.BoxGeometry;
  private readonly budGeo: THREE.SphereGeometry;
  private readonly stemMat: THREE.MeshLambertMaterial;
  private readonly leafMaterials = new Map<string, THREE.MeshLambertMaterial>();

  constructor() {
    this.stemGeo = new THREE.CylinderGeometry(0.048, 0.075, 0.72, 6);
    this.twigGeo = new THREE.CylinderGeometry(0.03, 0.045, 0.38, 5);
    this.leafGeo = new THREE.BoxGeometry(0.36, 0.14, 0.24);
    this.budGeo = new THREE.SphereGeometry(0.14, 8, 8);
    this.stemMat = new THREE.MeshLambertMaterial({ color: 0x6f4b32 });
  }

  /**
   * Sincroniza la capa 3D con los árboles en regeneración y devuelve las coordenadas
   * de cualquier brote recién aparecido para disparar feedback visual.
   */
  public sync(
    nodes: ReadonlyMap<string, RegrowingObjectRuntimeState>,
    nowMs: number
  ): Array<{ x: number; z: number }> {
    const activeSaplingUids = new Set<string>();
    const newlySprouted: Array<{ x: number; z: number }> = [];

    for (const [placeholderUid, entry] of nodes.entries()) {
      const info = inspectRegrowingObject(entry, nowMs);
      if (info.stage !== 'sapling') continue;
      activeSaplingUids.add(placeholderUid);

      if (this.nodesByUid.has(placeholderUid)) continue;

      const originalAsset = getAssetById(entry.originalAssetId);
      const leafColor = originalAsset?.accentHint ?? '#8fd95a';
      const wx = entry.stumpX + 0.5;
      const wz = entry.stumpY + 0.5;
      const built = this.createSaplingNode(wx, wz, leafColor);
      this.group.add(built.root);
      this.nodesByUid.set(placeholderUid, built);
      newlySprouted.push({ x: wx, z: wz });
    }

    for (const [uid, rendered] of this.nodesByUid.entries()) {
      if (!activeSaplingUids.has(uid)) {
        this.group.remove(rendered.root);
        this.nodesByUid.delete(uid);
      }
    }

    return newlySprouted;
  }

  public update(elapsedSec: number): void {
    let idx = 0;
    for (const node of this.nodesByUid.values()) {
      idx += 1;
      node.branchGroup.rotation.z = Math.sin(elapsedSec * 2.2 + idx * 1.4) * 0.07;
    }
  }

  public clear(): void {
    for (const node of this.nodesByUid.values()) {
      this.group.remove(node.root);
    }
    this.nodesByUid.clear();
  }

  public dispose(): void {
    this.clear();
    this.stemGeo.dispose();
    this.twigGeo.dispose();
    this.leafGeo.dispose();
    this.budGeo.dispose();
    this.stemMat.dispose();
    for (const mat of this.leafMaterials.values()) mat.dispose();
    this.leafMaterials.clear();
  }

  private getLeafMaterial(hex: string): THREE.MeshLambertMaterial {
    let mat = this.leafMaterials.get(hex);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
      this.leafMaterials.set(hex, mat);
    }
    return mat;
  }

  private createSaplingNode(
    worldX: number,
    worldZ: number,
    leafHex: string
  ): RenderedSaplingNode {
    const root = new THREE.Group();
    root.position.set(worldX, 0, worldZ);

    const branchGroup = new THREE.Group();
    // Nace claramente desde el borde superior del tocón (`res-stump` altura 0.44u) hacia arriba
    branchGroup.position.set(0.08, 0.42, 0.04);
    root.add(branchGroup);

    const mainStem = new THREE.Mesh(this.stemGeo, this.stemMat);
    mainStem.position.set(0.04, 0.34, 0);
    mainStem.rotation.z = -0.14;
    mainStem.castShadow = true;
    branchGroup.add(mainStem);

    const sideTwig = new THREE.Mesh(this.twigGeo, this.stemMat);
    sideTwig.position.set(-0.1, 0.44, 0.05);
    sideTwig.rotation.z = 0.52;
    sideTwig.castShadow = true;
    branchGroup.add(sideTwig);

    const leafMat = this.getLeafMaterial(leafHex);
    const crown = new THREE.Mesh(this.budGeo, leafMat);
    crown.position.set(0.08, 0.78, 0);
    crown.scale.set(1.25, 1.0, 1.25);
    crown.castShadow = true;
    branchGroup.add(crown);

    const leaves: ReadonlyArray<[number, number, number, number]> = [
      [0.22, 0.68, 0.04, -0.28],
      [-0.04, 0.72, -0.1, 0.22],
      [-0.22, 0.56, 0.1, 0.48],
      [0.24, 0.48, -0.08, -0.45],
    ];
    for (const [lx, ly, lz, rz] of leaves) {
      const leaf = new THREE.Mesh(this.leafGeo, leafMat);
      leaf.position.set(lx, ly, lz);
      leaf.rotation.z = rz;
      leaf.rotation.y = lx * 2.5;
      leaf.castShadow = true;
      branchGroup.add(leaf);
    }

    return { root, branchGroup };
  }
}
