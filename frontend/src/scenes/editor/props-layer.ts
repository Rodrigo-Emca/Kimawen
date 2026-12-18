import * as THREE from 'three';
import { getAssetById, type AssetDefinition, type TileFootprint } from '../../assets/library';
import {
  getRotatedFootprint,
  getTerrainAt,
  type MapDocument,
  type ObjectRotation,
  type TileCoord,
  type TileSplitCorner,
} from '../../core/map-editor';
import { footprintCenterToWorld, ISO_PITCH_RAD } from './camera-math';
import type { PixelMaterialPalette } from './pixel-textures';
import { buildStructureModel, disposeObject3DGeometries } from './structure-models';
import { isWaterTerrainId, WATER_SURFACE_Y } from './terrain-mesh';
import type { EditorTextureCache } from './texture-cache';
import { CORNER_TRIANGLES_LOCAL, createWaterTrianglePlaneGeometry } from './triangle-geometry';

const FORESHORTEN_COMPENSATION = 1 / Math.cos(ISO_PITCH_RAD);
const CARRY_BASE_LIFT_Y = 0.85;
const CARRY_BOB_AMPLITUDE = 0.085;
const CARRY_BOB_SPEED = 4.2;

export type GhostPreviewMode = 'place' | 'carry';
export type ObjectHoverTone = 'select' | 'danger';

export interface SelectionHighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CarriedPreviewEntry {
  uid: string;
  asset: AssetDefinition;
  relX: number;
  relY: number;
  rotation: ObjectRotation;
}

/**
 * Renderizado híbrido HD-2D de objetos (`PlacedObject`):
 * - `structure`: modelos 3D con texturas Soft Pixel Art firmemente anclados al suelo
 *   que respetan su rotación real (0°/90°/180°/270°) y proyectan sombras al girar con Q/E.
 * - `billboard`: sprites Soft Pixel Art orgánicos (árboles, arbustos, juncos, cultivos)
 *   anclados en base-centro que acompañan suavemente la rotación horizontal de cámara.
 * - `tile`: elementos planos sobre tierra o sobre el espejo de agua (ej. nenúfares).
 */
export class PropsRenderLayer {
  public readonly group = new THREE.Group();

  private readonly textureCache: EditorTextureCache;
  private readonly pixelPalette: PixelMaterialPalette;
  private readonly objectsGroup = new THREE.Group();
  private readonly structuresGroup = new THREE.Group();
  private readonly cursorGroup = new THREE.Group();

  private readonly uprightGeometry: THREE.PlaneGeometry;
  private readonly flatGeometry: THREE.PlaneGeometry;
  private readonly shadowGeometry: THREE.CircleGeometry;
  private readonly shadowMaterial: THREE.MeshBasicMaterial;

  private readonly cursorFillMaterial: THREE.MeshBasicMaterial;
  private readonly cursorBorderMaterial: THREE.LineBasicMaterial;
  private readonly cursorFillMesh: THREE.Mesh;
  private readonly cursorBorderLine: THREE.LineLoop;
  private readonly cursorBorderGeo: THREE.BufferGeometry;
  private readonly selectionGroup = new THREE.Group();
  private readonly selectionFillMaterial: THREE.MeshBasicMaterial;
  private readonly selectionBorderMaterial: THREE.LineBasicMaterial;
  private readonly hoverOutlineGroup = new THREE.Group();
  private readonly hoverEdgeSelectMat: THREE.LineBasicMaterial;
  private readonly hoverEdgeDangerMat: THREE.LineBasicMaterial;
  private readonly hoverTintSelectMat: THREE.MeshBasicMaterial;
  private readonly hoverTintDangerMat: THREE.MeshBasicMaterial;
  private readonly renderedByUid = new Map<
    string,
    {
      node: THREE.Object3D;
      asset: AssetDefinition;
      isBillboard: boolean;
      isFlat: boolean;
    }
  >();
  private hoveredUid: string | null = null;
  private hoveredTone: ObjectHoverTone = 'select';
  private hoverOutlineBillboard: THREE.Mesh | null = null;
  private readonly carriedGroupRoot = new THREE.Group();
  private readonly carriedGroundGroup = new THREE.Group();
  private readonly carriedFloatGroup = new THREE.Group();
  private readonly carriedFootprintValidMat: THREE.MeshBasicMaterial;
  private readonly carriedFootprintInvalidMat: THREE.MeshBasicMaterial;
  private readonly carriedBorderValidMat: THREE.LineBasicMaterial;
  private readonly carriedBorderInvalidMat: THREE.LineBasicMaterial;
  private readonly carriedTetherLine: THREE.Line;
  private readonly carriedTetherMaterial: THREE.LineBasicMaterial;
  private readonly carriedFacingMeshes: THREE.Mesh[] = [];
  private carriedCacheKey = '';
  private carriedLastValid = true;
  private readonly triCursorGroup = new THREE.Group();
  private readonly triCursorMeshes: Record<TileSplitCorner, THREE.Group>;
  private readonly ghostGroup = new THREE.Group();
  private readonly ghostContentGroup = new THREE.Group();
  private readonly ghostValidMaterial: THREE.MeshLambertMaterial;
  private readonly ghostInvalidMaterial: THREE.MeshLambertMaterial;
  private readonly carryShadowMesh: THREE.Mesh;
  private readonly carryShadowMaterial: THREE.MeshBasicMaterial;
  private readonly carryTetherMaterial: THREE.LineBasicMaterial;
  private readonly carryTetherLine: THREE.Line;
  private ghostAssetId: string | null = null;
  private ghostNode: THREE.Object3D | null = null;
  private ghostIsBillboard = false;
  private ghostIsFlat = false;
  private ghostMode: GhostPreviewMode = 'place';
  private ghostBaseSpan: TileFootprint = { width: 1, height: 1 };

  private readonly materialByAsset = new Map<string, THREE.MeshBasicMaterial>();
  private readonly facingMeshes: THREE.Mesh[] = [];
  private currentCameraYaw = Math.PI / 4;

  constructor(textureCache: EditorTextureCache, pixelPalette: PixelMaterialPalette) {
    this.textureCache = textureCache;
    this.pixelPalette = pixelPalette;

    this.uprightGeometry = new THREE.PlaneGeometry(1, 1);
    this.uprightGeometry.translate(0, 0.5, 0);

    this.flatGeometry = new THREE.PlaneGeometry(1, 1);
    this.flatGeometry.rotateX(-Math.PI / 2);

    this.shadowGeometry = new THREE.CircleGeometry(0.5, 16);
    this.shadowGeometry.rotateX(-Math.PI / 2);
    this.shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x261915,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });

    this.cursorFillMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd88a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.cursorFillMesh = new THREE.Mesh(this.flatGeometry, this.cursorFillMaterial);
    this.cursorFillMesh.position.y = 0.028;

    const borderPoints = [
      new THREE.Vector3(-0.5, 0.032, -0.5),
      new THREE.Vector3(0.5, 0.032, -0.5),
      new THREE.Vector3(0.5, 0.032, 0.5),
      new THREE.Vector3(-0.5, 0.032, 0.5),
    ];
    const cursorBorderGeo = new THREE.BufferGeometry().setFromPoints(borderPoints);
    this.cursorBorderGeo = cursorBorderGeo;
    this.cursorBorderMaterial = new THREE.LineBasicMaterial({
      color: 0xffe6a6,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.cursorBorderLine = new THREE.LineLoop(cursorBorderGeo, this.cursorBorderMaterial);

    this.selectionFillMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd26a,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.selectionBorderMaterial = new THREE.LineBasicMaterial({
      color: 0xfff4c2,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });

    this.hoverEdgeSelectMat = new THREE.LineBasicMaterial({
      color: 0xfff0a6,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.hoverEdgeDangerMat = new THREE.LineBasicMaterial({
      color: 0xff8a7a,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.hoverTintSelectMat = new THREE.MeshBasicMaterial({
      color: 0xffe48f,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.hoverTintDangerMat = new THREE.MeshBasicMaterial({
      color: 0xff6e5e,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.hoverOutlineGroup.renderOrder = 6;

    this.carriedFootprintValidMat = new THREE.MeshBasicMaterial({
      color: 0xffd878,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.carriedFootprintInvalidMat = new THREE.MeshBasicMaterial({
      color: 0xe06856,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.carriedBorderValidMat = new THREE.LineBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.carriedBorderInvalidMat = new THREE.LineBasicMaterial({
      color: 0xffa496,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const groupTetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.5, 0.03, 0.5),
      new THREE.Vector3(0.5, CARRY_BASE_LIFT_Y, 0.5),
    ]);
    this.carriedTetherMaterial = new THREE.LineBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.carriedTetherLine = new THREE.Line(groupTetherGeo, this.carriedTetherMaterial);
    this.carriedGroupRoot.add(this.carriedGroundGroup);
    this.carriedGroupRoot.add(this.carriedTetherLine);
    this.carriedGroupRoot.add(this.carriedFloatGroup);
    this.carriedGroupRoot.visible = false;

    this.cursorGroup.add(this.cursorFillMesh);
    this.cursorGroup.add(this.cursorBorderLine);
    this.cursorGroup.visible = false;

    this.triCursorMeshes = {
      nw: this.createTriangleCursorNode('nw'),
      ne: this.createTriangleCursorNode('ne'),
      sw: this.createTriangleCursorNode('sw'),
      se: this.createTriangleCursorNode('se'),
    };
    for (const node of Object.values(this.triCursorMeshes)) {
      node.visible = false;
      this.triCursorGroup.add(node);
    }
    this.triCursorGroup.visible = false;

    this.ghostValidMaterial = new THREE.MeshLambertMaterial({
      color: 0xffe29e,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.ghostInvalidMaterial = new THREE.MeshLambertMaterial({
      color: 0xe66b5c,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });

    this.carryShadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x1b1112,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.carryShadowMesh = new THREE.Mesh(this.shadowGeometry, this.carryShadowMaterial);
    this.carryShadowMesh.position.y = 0.022;
    this.carryShadowMesh.visible = false;

    const tetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(0, CARRY_BASE_LIFT_Y, 0),
    ]);
    this.carryTetherMaterial = new THREE.LineBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.carryTetherLine = new THREE.Line(tetherGeo, this.carryTetherMaterial);
    this.carryTetherLine.visible = false;

    this.ghostGroup.add(this.carryShadowMesh);
    this.ghostGroup.add(this.carryTetherLine);
    this.ghostGroup.add(this.ghostContentGroup);
    this.ghostGroup.visible = false;

    this.group.add(this.structuresGroup);
    this.group.add(this.objectsGroup);
    this.group.add(this.selectionGroup);
    this.group.add(this.hoverOutlineGroup);
    this.group.add(this.cursorGroup);
    this.group.add(this.triCursorGroup);
    this.group.add(this.ghostGroup);
    this.group.add(this.carriedGroupRoot);
  }

  public getRenderedObjectNode(uid: string): THREE.Object3D | null {
    return this.renderedByUid.get(uid)?.node ?? null;
  }

  public rebuild(map: MapDocument): void {
    this.clearHoverOutline();
    this.renderedByUid.clear();
    this.clearStructures();
    this.objectsGroup.clear();
    this.facingMeshes.length = 0;

    for (const placed of map.objects) {
      const asset = getAssetById(placed.assetId);
      if (!asset) continue;

      const span = getRotatedFootprint(placed.footprint, placed.rotation);
      const center = footprintCenterToWorld(placed.x, placed.y, span.width, span.height);
      const rotRad = -(placed.rotation * Math.PI) / 180;

      // 1. Estructuras, plantas bajas y props rígidos: geometría 3D real anclada al piso
      if (asset.renderStyle === 'structure') {
        const model = buildStructureModel(asset.id, this.pixelPalette);
        if (model) {
          const terrainId = getTerrainAt(map, placed.x, placed.y);
          const sitsOnWater = asset.id === 'plant-reeds' || asset.id === 'plant-lilypad';
          const groundY = sitsOnWater && isWaterTerrainId(terrainId) ? WATER_SURFACE_Y : 0;
          model.position.set(center.x, groundY, center.z);

          // Variación orgánica sutil de giro para plantas y arbustos cuando no tienen ángulo forzado
          const isOrganicPlant = asset.category === 'plantas' || asset.id === 'farm-sprouts';
          const organicTwist =
            isOrganicPlant && placed.rotation === 0
              ? ((Math.sin(placed.x * 12.9898 + placed.y * 78.233) * 43758.5453) % 1) * Math.PI * 2
              : 0;
          model.rotation.y = rotRad + organicTwist;

          // Si una cerca se coloca en diagonal (45°/135°/225°/315°), extiende su largo √2 para unir esquinas
          if (
            (asset.id === 'struct-fence-wood' || asset.id === 'struct-fence-broken') &&
            placed.rotation % 90 === 45
          ) {
            model.scale.set(Math.SQRT2, 1, 1);
          }
          model.userData.placedUid = placed.uid;
          this.structuresGroup.add(model);
          this.renderedByUid.set(placed.uid, {
            node: model,
            asset,
            isBillboard: false,
            isFlat: false,
          });
          continue;
        }
      }

      const material = this.getOrCreateSpriteMaterial(asset);

      // 2. Props planos (ej. parcelas de Tierra Arada o nenúfares sobre agua)
      if (asset.renderStyle === 'tile') {
        const terrainId = getTerrainAt(map, placed.x, placed.y);
        const isFarmPlot = Boolean(asset.canHostCrops);
        const surfaceY = isWaterTerrainId(terrainId)
          ? WATER_SURFACE_Y + 0.015
          : isFarmPlot
            ? 0.018
            : 0.022;
        const tileScale = isFarmPlot ? 0.98 : 0.94;
        const flatMesh = new THREE.Mesh(this.flatGeometry, material);
        flatMesh.position.set(center.x, surfaceY, center.z);
        flatMesh.scale.set(span.width * tileScale, 1, span.height * tileScale);
        flatMesh.rotation.y = rotRad;
        flatMesh.userData.placedUid = placed.uid;
        this.objectsGroup.add(flatMesh);
        this.renderedByUid.set(placed.uid, {
          node: flatMesh,
          asset,
          isBillboard: false,
          isFlat: true,
        });
        continue;
      }

      // 3. Árboles y vegetación orgánica: billboards Soft Pixel Art
      const visualSize = this.computeBillboardSize(asset, span);
      const terrainId = getTerrainAt(map, placed.x, placed.y);
      const baseY = isWaterTerrainId(terrainId) ? WATER_SURFACE_Y : 0;

      const shadowMesh = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
      shadowMesh.position.set(center.x, baseY + 0.012, center.z);
      shadowMesh.scale.set(span.width * 0.84, 1, span.height * 0.72);
      this.objectsGroup.add(shadowMesh);

      const spriteMesh = new THREE.Mesh(this.uprightGeometry, material);
      spriteMesh.position.set(center.x, baseY + 0.014, center.z);
      spriteMesh.scale.set(visualSize.width, visualSize.height, 1);
      spriteMesh.rotation.y = this.currentCameraYaw;
      spriteMesh.userData.placedUid = placed.uid;
      spriteMesh.userData.isBillboardPick = true;

      this.objectsGroup.add(spriteMesh);
      this.facingMeshes.push(spriteMesh);
      this.renderedByUid.set(placed.uid, {
        node: spriteMesh,
        asset,
        isBillboard: true,
        isFlat: false,
      });
    }
  }

  public updateCameraYaw(yawRad: number, elapsedSec = 0): void {
    this.currentCameraYaw = yawRad;
    for (let i = 0; i < this.facingMeshes.length; i += 1) {
      this.facingMeshes[i].rotation.y = yawRad;
    }
    if (this.ghostNode && this.ghostGroup.visible) {
      if (this.ghostIsBillboard) {
        this.ghostNode.rotation.y = yawRad;
      }
      if (this.ghostMode === 'carry') {
        const bob = Math.sin(elapsedSec * CARRY_BOB_SPEED) * CARRY_BOB_AMPLITUDE;
        const liftY = CARRY_BASE_LIFT_Y + bob;
        this.ghostContentGroup.position.y = liftY;
        const shadowScale = 1 - bob * 0.45;
        this.carryShadowMesh.scale.set(
          this.ghostBaseSpan.width * 0.86 * shadowScale,
          1,
          this.ghostBaseSpan.height * 0.86 * shadowScale
        );
        this.carryTetherLine.scale.set(1, liftY / CARRY_BASE_LIFT_Y, 1);
      }
    }
    if (this.hoverOutlineBillboard) {
      this.hoverOutlineBillboard.rotation.y = yawRad;
    }
    if (this.carriedGroupRoot.visible) {
      for (let i = 0; i < this.carriedFacingMeshes.length; i += 1) {
        this.carriedFacingMeshes[i].rotation.y = yawRad;
      }
      const bob = Math.sin(elapsedSec * CARRY_BOB_SPEED) * CARRY_BOB_AMPLITUDE;
      const liftY = CARRY_BASE_LIFT_Y + bob;
      this.carriedFloatGroup.position.y = liftY;
      this.carriedTetherLine.scale.set(1, liftY / CARRY_BASE_LIFT_Y, 1);
    }
  }

  /**
   * Realiza un raycast 3D contra estructuras, props planos y árboles billboard
   * para identificar con precisión el `uid` del objeto bajo el puntero.
   */
  public pickObjectUid(raycaster: THREE.Raycaster): string | null {
    const targets: THREE.Object3D[] = [this.structuresGroup, this.objectsGroup];
    const hits = raycaster.intersectObjects(targets, true);

    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      let foundUid: string | null = null;
      let isBillboard = false;

      while (node && node !== this.group) {
        if (typeof node.userData.placedUid === 'string') {
          foundUid = node.userData.placedUid;
          isBillboard = Boolean(node.userData.isBillboardPick);
          break;
        }
        node = node.parent;
      }

      if (!foundUid) continue;

      // En billboards 2D (árboles), ignoramos las esquinas transparentes del quad
      // para evitar robar clics al terreno vacío adyacente.
      if (isBillboard && hit.uv) {
        const u = hit.uv.x;
        const v = hit.uv.y;
        const dx = (u - 0.5) / 0.34;
        const dy = (v - 0.48) / 0.44;
        if (dx * dx + dy * dy > 1.05) {
          continue;
        }
      }

      return foundUid;
    }

    return null;
  }

  /**
   * Resalta el contorno real del objeto bajo el cursor (aristas 3D, silueta pixel-perfect
   * para árboles billboard o contorno exacto para parcelas planas).
   */
  public setHoveredObject(uid: string | null, tone: ObjectHoverTone = 'select'): void {
    if (uid === this.hoveredUid && tone === this.hoveredTone) {
      return;
    }

    this.clearHoverOutline();
    if (!uid) return;

    const record = this.renderedByUid.get(uid);
    if (!record) return;

    this.hoveredUid = uid;
    this.hoveredTone = tone;

    const edgeMat = tone === 'danger' ? this.hoverEdgeDangerMat : this.hoverEdgeSelectMat;
    const tintMat = tone === 'danger' ? this.hoverTintDangerMat : this.hoverTintSelectMat;

    // 1. Árbol / sprite 2D billboard: silueta exacta mediante shader sobre alpha de textura
    if (record.isBillboard) {
      const texture = record.asset.spriteUrl
        ? this.textureCache.getTexture(record.asset.spriteUrl)
        : null;
      const img = texture?.image as { width?: number; height?: number } | undefined;
      const texW = img?.width && img.width > 0 ? img.width : 128;
      const texH = img?.height && img.height > 0 ? img.height : 128;

      const outlineMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: texture },
          uColor: { value: new THREE.Color(tone === 'danger' ? 0xff7e70 : 0xfff0a2) },
          uTexelSize: { value: new THREE.Vector2(1 / texW, 1 / texH) },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uColor;
          uniform vec2 uTexelSize;
          varying vec2 vUv;
          void main() {
            float centerA = texture2D(uMap, vUv).a;
            if (centerA >= 0.35) {
              gl_FragColor = vec4(uColor, 0.16);
              return;
            }
            vec2 stepUv = uTexelSize * 2.6;
            float maxA = 0.0;
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(-stepUv.x, 0.0), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(0.0, stepUv.y), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(0.0, -stepUv.y), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(stepUv.x, stepUv.y), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(-stepUv.x, stepUv.y), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(stepUv.x, -stepUv.y), 0.001, 0.999)).a);
            maxA = max(maxA, texture2D(uMap, clamp(vUv + vec2(-stepUv.x, -stepUv.y), 0.001, 0.999)).a);
            if (maxA >= 0.35) {
              gl_FragColor = vec4(uColor, 0.96);
              return;
            }
            discard;
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

      const outlineMesh = new THREE.Mesh(this.uprightGeometry, outlineMat);
      outlineMesh.position.copy(record.node.position);
      outlineMesh.scale.copy(record.node.scale);
      outlineMesh.rotation.y = this.currentCameraYaw;
      outlineMesh.userData.ownedHoverMaterial = true;
      this.hoverOutlineGroup.add(outlineMesh);
      this.hoverOutlineBillboard = outlineMesh;
      return;
    }

    // 2. Prop plano (Tierra Arada / nenúfar): contorno luminoso ceñido a su borde
    if (record.isFlat) {
      const flatWrapper = new THREE.Group();
      flatWrapper.position.set(
        record.node.position.x,
        record.node.position.y + 0.01,
        record.node.position.z
      );
      flatWrapper.rotation.copy(record.node.rotation);
      flatWrapper.scale.copy(record.node.scale);

      const tint = new THREE.Mesh(this.flatGeometry, tintMat);
      const border = new THREE.LineLoop(this.cursorBorderGeo, edgeMat);
      border.position.y = 0.004;
      flatWrapper.add(tint);
      flatWrapper.add(border);
      this.hoverOutlineGroup.add(flatWrapper);
      return;
    }

    // 3. Estructura o planta 3D: aristas reales (EdgesGeometry) + sutil realce de volumen
    record.node.updateWorldMatrix(true, true);
    const wrapper = new THREE.Group();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    record.node.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !child.geometry) return;
      child.matrixWorld.decompose(pos, quat, scl);

      const tintClone = new THREE.Mesh(child.geometry, tintMat);
      tintClone.position.copy(pos);
      tintClone.quaternion.copy(quat);
      tintClone.scale.copy(scl);
      wrapper.add(tintClone);

      const edgesGeo = new THREE.EdgesGeometry(child.geometry, 28);
      const lines = new THREE.LineSegments(edgesGeo, edgeMat);
      lines.position.copy(pos);
      lines.quaternion.copy(quat);
      lines.scale.copy(scl);
      lines.userData.ownedHoverGeometry = true;
      wrapper.add(lines);
    });

    this.hoverOutlineGroup.add(wrapper);
  }

  public clearHoverOutline(): void {
    this.hoverOutlineGroup.traverse((child) => {
      if ((child instanceof THREE.Mesh || child instanceof THREE.LineSegments) && child.userData.ownedHoverGeometry) {
        child.geometry.dispose();
      }
      if (child instanceof THREE.Mesh && child.userData.ownedHoverMaterial && child.material instanceof THREE.Material) {
        child.material.dispose();
      }
    });
    this.hoverOutlineGroup.clear();
    this.hoverOutlineBillboard = null;
    this.hoveredUid = null;
  }

  public setSelectionHighlights(rects: readonly SelectionHighlightRect[]): void {
    this.selectionGroup.clear();
    for (const rect of rects) {
      const center = footprintCenterToWorld(rect.x, rect.y, rect.width, rect.height);
      const node = new THREE.Group();
      node.position.set(center.x, 0, center.z);
      node.scale.set(rect.width, 1, rect.height);

      const fill = new THREE.Mesh(this.flatGeometry, this.selectionFillMaterial);
      fill.position.y = 0.03;
      const border = new THREE.LineLoop(this.cursorBorderGeo, this.selectionBorderMaterial);
      node.add(fill);
      node.add(border);
      this.selectionGroup.add(node);
    }
  }

  public setCarriedGroupPreview(
    anchor: TileCoord | null,
    entries: readonly CarriedPreviewEntry[],
    valid: boolean
  ): void {
    if (!anchor || entries.length === 0) {
      this.clearCarriedGroupPreview();
      return;
    }

    this.clearPlacementGhost();
    this.cursorGroup.visible = false;
    this.triCursorGroup.visible = false;

    const cacheKey = entries
      .map((e) => `${e.uid}:${e.relX},${e.relY}:${e.rotation}`)
      .join('|');

    if (cacheKey !== this.carriedCacheKey) {
      this.clearCarriedMeshes();
      this.carriedCacheKey = cacheKey;
      this.carriedLastValid = !valid;

      for (const entry of entries) {
        const span = getRotatedFootprint(entry.asset.footprint, entry.rotation);
        const localCenter = footprintCenterToWorld(
          entry.relX,
          entry.relY,
          span.width,
          span.height
        );
        const rotRad = -(entry.rotation * Math.PI) / 180;

        // 1. Huella en el suelo + sombra proyectada
        const groundFootprint = new THREE.Group();
        groundFootprint.position.set(localCenter.x, 0, localCenter.z);
        groundFootprint.scale.set(span.width, 1, span.height);

        const fill = new THREE.Mesh(this.flatGeometry, this.carriedFootprintValidMat);
        fill.position.y = 0.028;
        fill.userData.isCarryFootprintFill = true;
        const border = new THREE.LineLoop(this.cursorBorderGeo, this.carriedBorderValidMat);
        border.userData.isCarryFootprintBorder = true;
        groundFootprint.add(fill);
        groundFootprint.add(border);
        this.carriedGroundGroup.add(groundFootprint);

        const shadow = new THREE.Mesh(this.shadowGeometry, this.carryShadowMaterial);
        shadow.position.set(localCenter.x, 0.022, localCenter.z);
        shadow.scale.set(span.width * 0.86, 1, span.height * 0.86);
        this.carriedGroundGroup.add(shadow);

        // 2. Modelo / sprite / parcela flotando
        let floatNode: THREE.Object3D | null = null;
        if (entry.asset.renderStyle === 'structure') {
          const model = buildStructureModel(entry.asset.id, this.pixelPalette);
          if (model) {
            model.position.set(localCenter.x, 0, localCenter.z);
            model.rotation.y = rotRad;
            if (
              (entry.asset.id === 'struct-fence-wood' ||
                entry.asset.id === 'struct-fence-broken') &&
              entry.rotation % 90 === 45
            ) {
              model.scale.set(Math.SQRT2, 1, 1);
            }
            model.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.userData.originalMaterial = child.material;
                child.userData.isCarryStructureMesh = true;
                child.castShadow = false;
                child.receiveShadow = false;
              }
            });
            floatNode = model;
          }
        }

        if (!floatNode && entry.asset.renderStyle === 'tile') {
          const flatMat = new THREE.MeshBasicMaterial({
            map: entry.asset.spriteUrl
              ? this.textureCache.getTexture(entry.asset.spriteUrl)
              : null,
            color: 0xffffff,
            transparent: true,
            opacity: 0.96,
            alphaTest: 0.25,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const flatMesh = new THREE.Mesh(this.flatGeometry, flatMat);
          const tileScale = entry.asset.canHostCrops ? 0.98 : 0.94;
          flatMesh.position.set(localCenter.x, 0, localCenter.z);
          flatMesh.scale.set(span.width * tileScale, 1, span.height * tileScale);
          flatMesh.rotation.y = rotRad;
          flatMesh.userData.ownedCarryMaterial = true;
          flatMesh.userData.isCarrySprite = true;
          floatNode = flatMesh;
        }

        if (!floatNode) {
          const spriteMat = new THREE.MeshBasicMaterial({
            map: entry.asset.spriteUrl
              ? this.textureCache.getTexture(entry.asset.spriteUrl)
              : null,
            color: 0xffffff,
            transparent: true,
            opacity: 0.96,
            alphaTest: 0.25,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const sprite = new THREE.Mesh(this.uprightGeometry, spriteMat);
          const visualSize = this.computeBillboardSize(entry.asset, span);
          sprite.position.set(localCenter.x, 0, localCenter.z);
          sprite.scale.set(visualSize.width, visualSize.height, 1);
          sprite.rotation.y = this.currentCameraYaw;
          sprite.userData.ownedCarryMaterial = true;
          sprite.userData.isCarrySprite = true;
          this.carriedFacingMeshes.push(sprite);
          floatNode = sprite;
        }

        this.carriedFloatGroup.add(floatNode);
      }
    }

    if (valid !== this.carriedLastValid) {
      this.carriedLastValid = valid;
      this.carriedTetherMaterial.color.setHex(valid ? 0xffe49c : 0xff8a7a);
      this.carriedGroundGroup.traverse((child) => {
        if (child instanceof THREE.Mesh && child.userData.isCarryFootprintFill) {
          child.material = valid ? this.carriedFootprintValidMat : this.carriedFootprintInvalidMat;
        } else if (child instanceof THREE.Line && child.userData.isCarryFootprintBorder) {
          child.material = valid ? this.carriedBorderValidMat : this.carriedBorderInvalidMat;
        }
      });
      this.carriedFloatGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (child.userData.isCarryStructureMesh) {
            child.material =
              valid && child.userData.originalMaterial
                ? child.userData.originalMaterial
                : this.ghostInvalidMaterial;
          } else if (child.userData.isCarrySprite && child.material instanceof THREE.MeshBasicMaterial) {
            child.material.color.setHex(valid ? 0xffffff : 0xff9e92);
          }
        }
      });
    }

    this.carriedGroupRoot.position.set(anchor.x, 0, anchor.y);
    this.carriedFloatGroup.position.y = CARRY_BASE_LIFT_Y;
    this.carriedGroupRoot.visible = true;
  }

  public clearCarriedGroupPreview(): void {
    this.carriedGroupRoot.visible = false;
  }

  public setHoverTile(
    tile: TileCoord | null,
    footprint: TileFootprint = { width: 1, height: 1 },
    valid = true
  ): void {
    this.clearPlacementGhost();
    this.clearCarriedGroupPreview();
    this.triCursorGroup.visible = false;
    if (!tile) {
      this.cursorGroup.visible = false;
      return;
    }

    const center = footprintCenterToWorld(tile.x, tile.y, footprint.width, footprint.height);
    this.cursorGroup.position.set(center.x, 0, center.z);
    this.cursorGroup.scale.set(footprint.width, 1, footprint.height);

    const fillHex = valid ? 0xffd88a : 0xe06856;
    const borderHex = valid ? 0xfff0c2 : 0xff9e8f;
    this.cursorFillMaterial.color.setHex(fillHex);
    this.cursorBorderMaterial.color.setHex(borderHex);
    this.cursorGroup.visible = true;
  }

  public setHoverTriangle(
    tile: TileCoord | null,
    corner: TileSplitCorner = 'nw',
    valid = true
  ): void {
    this.clearPlacementGhost();
    this.clearCarriedGroupPreview();
    this.cursorGroup.visible = false;
    if (!tile) {
      this.triCursorGroup.visible = false;
      return;
    }

    const fillHex = valid ? 0xffd88a : 0xe06856;
    const borderHex = valid ? 0xfff0c2 : 0xff9e8f;
    this.cursorFillMaterial.color.setHex(fillHex);
    this.cursorBorderMaterial.color.setHex(borderHex);

    this.triCursorGroup.position.set(tile.x + 0.5, 0, tile.y + 0.5);
    for (const [key, node] of Object.entries(this.triCursorMeshes)) {
      node.visible = key === corner;
    }
    this.triCursorGroup.visible = true;
  }

  public setPlacementGhost(
    tile: TileCoord | null,
    asset: AssetDefinition | null,
    rotation: ObjectRotation,
    valid: boolean,
    mode: GhostPreviewMode = 'place'
  ): void {
    this.clearCarriedGroupPreview();
    if (!tile || !asset || asset.kind !== 'prop') {
      this.clearPlacementGhost();
      this.cursorGroup.visible = false;
      this.triCursorGroup.visible = false;
      return;
    }

    const span = getRotatedFootprint(asset.footprint, rotation);
    const center = footprintCenterToWorld(tile.x, tile.y, span.width, span.height);
    this.ghostMode = mode;
    this.ghostBaseSpan = span;

    // Resaltado del footprint en el suelo
    this.triCursorGroup.visible = false;
    this.cursorGroup.position.set(center.x, 0, center.z);
    this.cursorGroup.scale.set(span.width, 1, span.height);
    const validFill = mode === 'carry' ? 0xffd878 : 0x9ce37a;
    const validBorder = mode === 'carry' ? 0xfff3c4 : 0xd9ffbf;
    this.cursorFillMaterial.color.setHex(valid ? validFill : 0xe06856);
    this.cursorBorderMaterial.color.setHex(valid ? validBorder : 0xffa496);
    this.cursorGroup.visible = true;

    // Reconstruimos el fantasma solo si cambió el recurso seleccionado
    if (this.ghostAssetId !== asset.id) {
      this.disposeGhostNode();
      this.ghostAssetId = asset.id;

      if (asset.renderStyle === 'structure') {
        const model = buildStructureModel(asset.id, this.pixelPalette);
        if (model) {
          model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.userData.originalMaterial = child.material;
              child.castShadow = false;
              child.receiveShadow = false;
            }
          });
          this.ghostNode = model;
          this.ghostIsBillboard = false;
          this.ghostIsFlat = false;
        }
      }

      if (!this.ghostNode && asset.renderStyle === 'tile') {
        const flatMat = new THREE.MeshBasicMaterial({
          map: asset.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : null,
          color: 0xffffff,
          transparent: true,
          opacity: 0.88,
          alphaTest: 0.25,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const flatMesh = new THREE.Mesh(this.flatGeometry, flatMat);
        flatMesh.scale.set(span.width * 0.94, 1, span.height * 0.94);
        this.ghostNode = flatMesh;
        this.ghostIsBillboard = false;
        this.ghostIsFlat = true;
      }

      if (!this.ghostNode) {
        const spriteMat = new THREE.MeshBasicMaterial({
          map: asset.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : null,
          color: 0xffffff,
          transparent: true,
          opacity: 0.68,
          alphaTest: 0.25,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const sprite = new THREE.Mesh(this.uprightGeometry, spriteMat);
        const visualSize = this.computeBillboardSize(asset, span);
        sprite.scale.set(visualSize.width, visualSize.height, 1);
        this.ghostNode = sprite;
        this.ghostIsBillboard = true;
        this.ghostIsFlat = false;
      }

      this.ghostContentGroup.add(this.ghostNode);
    }

    if (this.ghostNode) {
      const isCarry = mode === 'carry';
      this.ghostGroup.position.set(center.x, 0, center.z);
      this.ghostContentGroup.position.set(0, isCarry ? CARRY_BASE_LIFT_Y : 0.02, 0);

      // Sombra proyectada en el suelo y línea guía vertical estilo "garra mecánica"
      this.carryShadowMesh.visible = isCarry;
      this.carryTetherLine.visible = isCarry;
      if (isCarry) {
        this.carryShadowMesh.scale.set(span.width * 0.86, 1, span.height * 0.86);
        this.carryTetherMaterial.color.setHex(valid ? 0xffe49c : 0xff8a7a);
        this.carryTetherLine.scale.set(1, 1, 1);
      }

      if (this.ghostIsBillboard) {
        this.ghostNode.rotation.set(0, this.currentCameraYaw, 0);
        if (this.ghostNode instanceof THREE.Mesh && this.ghostNode.material instanceof THREE.MeshBasicMaterial) {
          this.ghostNode.material.opacity = isCarry ? 0.96 : 0.68;
          this.ghostNode.material.color.setHex(
            valid ? (isCarry ? 0xffffff : 0xe8ffd6) : 0xff9e92
          );
        }
      } else if (this.ghostIsFlat) {
        this.ghostNode.rotation.set(0, -(rotation * Math.PI) / 180, 0);
        if (this.ghostNode instanceof THREE.Mesh && this.ghostNode.material instanceof THREE.MeshBasicMaterial) {
          this.ghostNode.material.opacity = isCarry ? 0.96 : 0.72;
          this.ghostNode.material.color.setHex(
            valid ? (isCarry ? 0xffffff : 0xe8ffd6) : 0xff9e92
          );
        }
      } else {
        this.ghostNode.rotation.set(0, -(rotation * Math.PI) / 180, 0);
        const fenceStretch =
          (asset.id === 'struct-fence-wood' || asset.id === 'struct-fence-broken') &&
          rotation % 90 === 45
            ? Math.SQRT2
            : 1;
        this.ghostNode.scale.set(fenceStretch, 1, 1);

        this.ghostNode.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            if (isCarry && valid && child.userData.originalMaterial) {
              child.material = child.userData.originalMaterial;
            } else {
              child.material = valid ? this.ghostValidMaterial : this.ghostInvalidMaterial;
            }
          }
        });
      }
      this.ghostGroup.visible = true;
    }
  }

  public clearPlacementGhost(): void {
    this.ghostGroup.visible = false;
  }

  public dispose(): void {
    this.clearHoverOutline();
    this.renderedByUid.clear();
    this.disposeGhostNode();
    this.clearCarriedMeshes();
    this.selectionGroup.clear();
    this.ghostValidMaterial.dispose();
    this.ghostInvalidMaterial.dispose();
    this.hoverEdgeSelectMat.dispose();
    this.hoverEdgeDangerMat.dispose();
    this.hoverTintSelectMat.dispose();
    this.hoverTintDangerMat.dispose();
    this.selectionFillMaterial.dispose();
    this.selectionBorderMaterial.dispose();
    this.carriedFootprintValidMat.dispose();
    this.carriedFootprintInvalidMat.dispose();
    this.carriedBorderValidMat.dispose();
    this.carriedBorderInvalidMat.dispose();
    this.carriedTetherMaterial.dispose();
    this.carriedTetherLine.geometry.dispose();
    this.carryShadowMaterial.dispose();
    this.carryTetherMaterial.dispose();
    this.carryTetherLine.geometry.dispose();
    this.clearStructures();
    this.objectsGroup.clear();
    this.facingMeshes.length = 0;

    for (const mat of this.materialByAsset.values()) {
      mat.dispose();
    }
    this.materialByAsset.clear();

    for (const node of Object.values(this.triCursorMeshes)) {
      node.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
          child.geometry.dispose();
        }
      });
    }

    this.uprightGeometry.dispose();
    this.flatGeometry.dispose();
    this.shadowGeometry.dispose();
    this.shadowMaterial.dispose();
    this.cursorFillMaterial.dispose();
    this.cursorBorderMaterial.dispose();
    this.cursorBorderLine.geometry.dispose();
  }

  private clearCarriedMeshes(): void {
    this.carriedFloatGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.userData.ownedCarryMaterial && child.material instanceof THREE.Material) {
          child.material.dispose();
        }
        if (child.userData.isCarryStructureMesh) {
          child.geometry.dispose();
        }
      }
    });
    this.carriedFloatGroup.clear();
    this.carriedGroundGroup.clear();
    this.carriedFacingMeshes.length = 0;
    this.carriedCacheKey = '';
  }

  private disposeGhostNode(): void {
    if (!this.ghostNode) return;
    if (this.ghostIsBillboard || this.ghostIsFlat) {
      if (this.ghostNode instanceof THREE.Mesh && this.ghostNode.material instanceof THREE.Material) {
        this.ghostNode.material.dispose();
      }
    } else {
      disposeObject3DGeometries(this.ghostNode);
    }
    this.ghostContentGroup.remove(this.ghostNode);
    this.ghostNode = null;
    this.ghostAssetId = null;
    this.ghostIsBillboard = false;
    this.ghostIsFlat = false;
  }

  private createTriangleCursorNode(corner: TileSplitCorner): THREE.Group {
    const group = new THREE.Group();
    const fillGeo = createWaterTrianglePlaneGeometry(corner);
    const fillMesh = new THREE.Mesh(fillGeo, this.cursorFillMaterial);
    fillMesh.position.y = 0.03;
    group.add(fillMesh);

    const verts = CORNER_TRIANGLES_LOCAL[corner];
    const borderPoints = verts.map(([vx, vz]) => new THREE.Vector3(vx - 0.5, 0.034, vz - 0.5));
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPoints);
    const borderLoop = new THREE.LineLoop(borderGeo, this.cursorBorderMaterial);
    group.add(borderLoop);
    return group;
  }

  private clearStructures(): void {
    for (const child of this.structuresGroup.children) {
      disposeObject3DGeometries(child);
    }
    this.structuresGroup.clear();
  }

  private computeBillboardSize(
    asset: AssetDefinition,
    span: TileFootprint
  ): { width: number; height: number } {
    const maxSpan = Math.max(span.width, span.height);
    const baseHeight = (asset.heightTiles ?? 1.1) * FORESHORTEN_COMPENSATION;
    const size = Math.max(baseHeight * 0.96, maxSpan * 0.95);
    return { width: size, height: size };
  }

  private getOrCreateSpriteMaterial(asset: AssetDefinition): THREE.MeshBasicMaterial {
    const cached = this.materialByAsset.get(asset.id);
    if (cached) return cached;

    const texture = asset.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : undefined;
    const material = new THREE.MeshBasicMaterial({
      map: texture ?? null,
      color: texture ? 0xffffff : new THREE.Color(asset.colorHint),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });

    this.materialByAsset.set(asset.id, material);
    return material;
  }
}
