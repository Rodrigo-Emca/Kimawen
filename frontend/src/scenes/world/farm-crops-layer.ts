import * as THREE from 'three';
import {
  inspectFarmPlot,
  type FarmCropStage,
  type FarmPlotRuntimeState,
} from '../../core/gameplay';

interface RenderedCropNode {
  root: THREE.Group;
  stage: FarmCropStage;
  needsWater: boolean;
  accentColor: string;
  harvestIcon: string;
  badgeSprite: THREE.Sprite | null;
  cropVisualGroup: THREE.Group;
  wetOverlay: THREE.Mesh;
}

/**
 * Capa 3D dedicada para renderizar los cultivos plantados sobre parcelas de Tierra Arada:
 * - Humedad visual (tierra más oscura cuando está regada)
 * - Etapa 0 (`seed`): montículo con semillas recién sembradas
 * - Etapa 1 (`sprout`): brote verde en crecimiento
 * - Etapa 2 (`mature`): planta frondosa con frutos del color de la semilla
 * - Insignia flotante (`💧` cuando pide riego, `✨<fruto>` cuando está listo para cosechar)
 */
export class FarmCropsRenderLayer {
  public readonly group = new THREE.Group();

  private readonly nodesByKey = new Map<string, RenderedCropNode>();
  private readonly badgeTextures = new Map<string, THREE.CanvasTexture>();
  private readonly wetGeo: THREE.PlaneGeometry;
  private readonly wetMat: THREE.MeshBasicMaterial;
  private readonly moundGeo: THREE.CylinderGeometry;
  private readonly moundMat: THREE.MeshLambertMaterial;
  private readonly seedDotGeo: THREE.SphereGeometry;
  private readonly seedDotMat: THREE.MeshLambertMaterial;
  private readonly stemGeo: THREE.CylinderGeometry;
  private readonly stemMat: THREE.MeshLambertMaterial;
  private readonly leafGeo: THREE.BoxGeometry;
  private readonly leafMat: THREE.MeshLambertMaterial;
  private readonly fruitGeo: THREE.SphereGeometry;
  private readonly fruitMaterials = new Map<string, THREE.MeshLambertMaterial>();

  constructor() {
    this.wetGeo = new THREE.PlaneGeometry(0.92, 0.92);
    this.wetGeo.rotateX(-Math.PI / 2);
    this.wetMat = new THREE.MeshBasicMaterial({
      color: 0x2e1b10,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    this.moundGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.09, 8);
    this.moundMat = new THREE.MeshLambertMaterial({ color: 0x5c3a25 });

    this.seedDotGeo = new THREE.SphereGeometry(0.045, 6, 6);
    this.seedDotMat = new THREE.MeshLambertMaterial({ color: 0xe7c676 });

    this.stemGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.36, 6);
    this.stemMat = new THREE.MeshLambertMaterial({ color: 0x5f943c });

    this.leafGeo = new THREE.BoxGeometry(0.24, 0.06, 0.14);
    this.leafMat = new THREE.MeshLambertMaterial({ color: 0x7cb548 });

    this.fruitGeo = new THREE.SphereGeometry(0.085, 8, 8);
  }

  public sync(plots: ReadonlyMap<string, FarmPlotRuntimeState>, nowMs: number): void {
    // 1. Quitar parcelas que ya no tienen cultivo
    for (const [key, rendered] of this.nodesByKey.entries()) {
      if (!plots.has(key)) {
        this.disposeRenderedNode(rendered);
        this.group.remove(rendered.root);
        this.nodesByKey.delete(key);
      }
    }

    // 2. Crear o actualizar cada cultivo activo
    for (const [key, plot] of plots.entries()) {
      const info = inspectFarmPlot(plot, nowMs);
      const accentColor = info.profile?.accentColor ?? '#f3c75a';
      const harvestIcon = info.harvestItem?.icon ?? info.seedItem?.icon ?? '🌾';
      const existing = this.nodesByKey.get(key);

      if (
        existing &&
        existing.stage === info.stage &&
        existing.needsWater === info.needsWater &&
        existing.accentColor === accentColor &&
        existing.harvestIcon === harvestIcon
      ) {
        continue;
      }

      if (existing) {
        this.disposeRenderedNode(existing);
        this.group.remove(existing.root);
        this.nodesByKey.delete(key);
      }

      const built = this.createCropNode(
        plot.x + 0.5,
        plot.y + 0.5,
        info.stage,
        info.needsWater,
        accentColor,
        harvestIcon
      );
      this.group.add(built.root);
      this.nodesByKey.set(key, built);
    }
  }

  public update(elapsedSec: number): void {
    let idx = 0;
    for (const node of this.nodesByKey.values()) {
      idx += 1;
      if (node.stage !== 'seed') {
        node.cropVisualGroup.rotation.z = Math.sin(elapsedSec * 2.4 + idx * 1.1) * 0.05;
      }
      if (node.badgeSprite) {
        const baseY = node.stage === 'mature' ? 1.05 : node.stage === 'sprout' ? 0.88 : 0.68;
        node.badgeSprite.position.y = baseY + Math.sin(elapsedSec * 4.0 + idx) * 0.06;
      }
    }
  }

  public clear(): void {
    for (const node of this.nodesByKey.values()) {
      this.disposeRenderedNode(node);
      this.group.remove(node.root);
    }
    this.nodesByKey.clear();
  }

  public dispose(): void {
    this.clear();
    this.wetGeo.dispose();
    this.wetMat.dispose();
    this.moundGeo.dispose();
    this.moundMat.dispose();
    this.seedDotGeo.dispose();
    this.seedDotMat.dispose();
    this.stemGeo.dispose();
    this.stemMat.dispose();
    this.leafGeo.dispose();
    this.leafMat.dispose();
    this.fruitGeo.dispose();
    for (const mat of this.fruitMaterials.values()) mat.dispose();
    this.fruitMaterials.clear();
    for (const tex of this.badgeTextures.values()) tex.dispose();
    this.badgeTextures.clear();
  }

  private getFruitMaterial(hex: string): THREE.MeshLambertMaterial {
    let mat = this.fruitMaterials.get(hex);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
      this.fruitMaterials.set(hex, mat);
    }
    return mat;
  }

  private getBadgeTexture(kind: 'water' | 'ready', icon: string): THREE.CanvasTexture {
    const key = `${kind}:${icon}`;
    const cached = this.badgeTextures.get(key);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 36, 0, Math.PI * 2);
      ctx.fillStyle = kind === 'water' ? 'rgba(26, 54, 78, 0.88)' : 'rgba(66, 44, 18, 0.92)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = kind === 'water' ? '#7dd3fc' : '#f7d170';
      ctx.stroke();

      ctx.font = '42px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'water' ? '💧' : icon, 48, 50);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    this.badgeTextures.set(key, texture);
    return texture;
  }

  private createCropNode(
    worldX: number,
    worldZ: number,
    stage: FarmCropStage,
    needsWater: boolean,
    accentColor: string,
    harvestIcon: string
  ): RenderedCropNode {
    const root = new THREE.Group();
    root.position.set(worldX, 0, worldZ);

    const wetOverlay = new THREE.Mesh(this.wetGeo, this.wetMat);
    wetOverlay.position.y = 0.036;
    wetOverlay.visible = !needsWater && stage !== 'mature';
    root.add(wetOverlay);

    const cropVisualGroup = new THREE.Group();
    root.add(cropVisualGroup);

    // Base de tierra sembrada
    const mound = new THREE.Mesh(this.moundGeo, this.moundMat);
    mound.position.y = 0.055;
    cropVisualGroup.add(mound);

    if (stage === 'seed') {
      const offsets: ReadonlyArray<[number, number]> = [
        [-0.08, -0.05],
        [0.08, -0.03],
        [0, 0.07],
      ];
      for (const [ox, oz] of offsets) {
        const dot = new THREE.Mesh(this.seedDotGeo, this.seedDotMat);
        dot.position.set(ox, 0.11, oz);
        cropVisualGroup.add(dot);
      }
    } else if (stage === 'sprout') {
      const stem = new THREE.Mesh(this.stemGeo, this.stemMat);
      stem.position.y = 0.24;
      cropVisualGroup.add(stem);

      const leafL = new THREE.Mesh(this.leafGeo, this.leafMat);
      leafL.position.set(-0.11, 0.34, 0);
      leafL.rotation.z = 0.35;
      cropVisualGroup.add(leafL);

      const leafR = new THREE.Mesh(this.leafGeo, this.leafMat);
      leafR.position.set(0.11, 0.32, 0.03);
      leafR.rotation.z = -0.35;
      cropVisualGroup.add(leafR);
    } else {
      // Maduro: planta frondosa + frutos destacados
      const stemPositions: ReadonlyArray<[number, number, number]> = [
        [0, 0, 1.35],
        [-0.14, 0.1, 1.15],
        [0.14, -0.08, 1.2],
      ];
      const fruitMat = this.getFruitMaterial(accentColor);
      for (const [sx, sz, scaleY] of stemPositions) {
        const stem = new THREE.Mesh(this.stemGeo, this.stemMat);
        stem.position.set(sx, 0.22 * scaleY, sz);
        stem.scale.set(1.1, scaleY, 1.1);
        cropVisualGroup.add(stem);

        const leaf = new THREE.Mesh(this.leafGeo, this.leafMat);
        leaf.position.set(sx + 0.08, 0.34 * scaleY, sz);
        leaf.rotation.y = sx * 3;
        cropVisualGroup.add(leaf);

        const fruit = new THREE.Mesh(this.fruitGeo, fruitMat);
        fruit.position.set(sx, 0.48 * scaleY, sz);
        cropVisualGroup.add(fruit);
      }
    }

    let badgeSprite: THREE.Sprite | null = null;
    if (stage === 'mature' || needsWater) {
      const texture = this.getBadgeTexture(stage === 'mature' ? 'ready' : 'water', harvestIcon);
      const spriteMat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      });
      badgeSprite = new THREE.Sprite(spriteMat);
      badgeSprite.scale.set(0.46, 0.46, 1);
      badgeSprite.position.set(0, stage === 'mature' ? 1.05 : 0.78, 0);
      root.add(badgeSprite);
    }

    return {
      root,
      stage,
      needsWater,
      accentColor,
      harvestIcon,
      badgeSprite,
      cropVisualGroup,
      wetOverlay,
    };
  }

  private disposeRenderedNode(node: RenderedCropNode): void {
    if (node.badgeSprite) {
      node.badgeSprite.material.dispose();
    }
  }
}
