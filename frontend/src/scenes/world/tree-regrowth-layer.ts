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
 * Capa 3D que renderiza el brote vivo (rama tierna con hojas) surgiendo directamente
 * del tocón talado (`res-stump`) cuando un árbol entra en su etapa de brote (`sapling`).
 */
export class TreeRegrowthRenderLayer {
  public readonly group = new THREE.Group();

  private readonly nodesByUid = new Map<string, RenderedSaplingNode>();
  private readonly stemGeo: THREE.CylinderGeometry;
  private readonly twigGeo: THREE.CylinderGeometry;
  private readonly leafGeo: THREE.BoxGeometry;
  private readonly stemMat: THREE.MeshLambertMaterial;
  private readonly leafMaterials = new Map<string, THREE.MeshLambertMaterial>();

  constructor() {
    this.stemGeo = new THREE.CylinderGeometry(0.032, 0.055, 0.56, 6);
    this.twigGeo = new THREE.CylinderGeometry(0.02, 0.03, 0.28, 5);
    this.leafGeo = new THREE.BoxGeometry(0.24, 0.08, 0.16);
    this.stemMat = new THREE.MeshLambertMaterial({ color: 0x6f4b32 });
  }

  public sync(
    nodes: ReadonlyMap<string, RegrowingObjectRuntimeState>,
    nowMs: number
  ): void {
    const activeSaplingUids = new Set<string>();

    for (const [placeholderUid, entry] of nodes.entries()) {
      const info = inspectRegrowingObject(entry, nowMs);
      if (info.stage !== 'sapling') continue;
      activeSaplingUids.add(placeholderUid);

      if (this.nodesByUid.has(placeholderUid)) continue;

      const originalAsset = getAssetById(entry.originalAssetId);
      const leafColor = originalAsset?.accentHint ?? '#88b852';
      const built = this.createSaplingNode(entry.stumpX + 0.5, entry.stumpY + 0.5, leafColor);
      this.group.add(built.root);
      this.nodesByUid.set(placeholderUid, built);
    }

    for (const [uid, rendered] of this.nodesByUid.entries()) {
      if (!activeSaplingUids.has(uid)) {
        this.group.remove(rendered.root);
        this.nodesByUid.delete(uid);
      }
    }
  }

  public update(elapsedSec: number): void {
    let idx = 0;
    for (const node of this.nodesByUid.values()) {
      idx += 1;
      node.branchGroup.rotation.z = Math.sin(elapsedSec * 2.1 + idx * 1.4) * 0.065;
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
    // Anclado sobre el borde superior-lateral del tocón
    branchGroup.position.set(0.1, 0.32, 0.06);
    root.add(branchGroup);

    const mainStem = new THREE.Mesh(this.stemGeo, this.stemMat);
    mainStem.position.set(0.04, 0.25, 0);
    mainStem.rotation.z = -0.18;
    branchGroup.add(mainStem);

    const sideTwig = new THREE.Mesh(this.twigGeo, this.stemMat);
    sideTwig.position.set(-0.06, 0.34, 0.04);
    sideTwig.rotation.z = 0.55;
    branchGroup.add(sideTwig);

    const leafMat = this.getLeafMaterial(leafHex);
    const leaves: ReadonlyArray<[number, number, number, number]> = [
      [0.14, 0.52, 0.02, -0.25],
      [0.02, 0.58, -0.06, 0.2],
      [-0.14, 0.44, 0.08, 0.45],
      [0.18, 0.38, -0.05, -0.45],
    ];
    for (const [lx, ly, lz, rz] of leaves) {
      const leaf = new THREE.Mesh(this.leafGeo, leafMat);
      leaf.position.set(lx, ly, lz);
      leaf.rotation.z = rz;
      leaf.rotation.y = lx * 2.5;
      branchGroup.add(leaf);
    }

    return { root, branchGroup };
  }
}
