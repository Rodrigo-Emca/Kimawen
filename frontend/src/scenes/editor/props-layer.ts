import * as THREE from 'three';
import { getAssetById, type AssetDefinition, type TileFootprint } from '../../assets/library';
import {
  getElevationYAt,
  getRotatedFootprint,
  getTerrainAt,
  type MapDocument,
  type ObjectRotation,
  type TileCoord,
  type TileSplitCorner,
} from '../../core/map-editor';
import { FIXED_ISOMETRIC_YAW_RAD, footprintCenterToWorld, ISO_PITCH_RAD } from './camera-math';
import type { PixelMaterialPalette } from './pixel-textures';
import { buildStructureModel, disposeObject3DGeometries } from './structure-models';
import { isWaterTerrainId, WATER_SURFACE_Y } from './terrain-mesh';
import type { EditorTextureCache } from './texture-cache';
import { CORNER_TRIANGLES_LOCAL, createWaterTrianglePlaneGeometry } from './triangle-geometry';

const FORESHORTEN_COMPENSATION = 1 / Math.cos(ISO_PITCH_RAD);
const CARRY_BASE_LIFT_Y = 0.85;
const CARRY_BOB_AMPLITUDE = 0.085;
const CARRY_BOB_SPEED = 4.2;
const OCCLUSION_TARGET_OPACITY = 0.4;
const OCCLUSION_LERP_RATE = 10;
const CAMPFIRE_FRAME_SEQUENCE: readonly number[] = [0, 1, 2, 3, 1, 2, 0, 3];
const CAMPFIRE_BASE_FRAME_SEC = 0.145; // ~7 FPS (entre 6 y 8 FPS según README-uso-fogata.md)
const CAMPFIRE_SHEET_URL = './assets/library/estructuras/prop-campfire-sheet.png';

interface AnimatedCampfireEntry {
  texture: THREE.Texture;
  light: THREE.PointLight;
  haloMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  baseIntensity: number;
  phaseOffset: number;
  seqIndex: number;
  frameTimer: number;
}

interface LanternLightEntry {
  light: THREE.PointLight;
  haloMat: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

interface OccluderEntry {
  mesh: THREE.Mesh;
  baseMaterial: THREE.MeshLambertMaterial;
  fadeMaterial: THREE.MeshLambertMaterial | null;
  worldX: number;
  worldY: number;
  worldZ: number;
  width: number;
  height: number;
  opacity: number;
}

interface ContactShadowSpec {
  scaleX: number;
  scaleZ: number;
  backOffset: number;
  opacity: number;
}

interface ElongatedDepthEntry {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface FixedIsoSpriteSpec {
  width: number;
  height: number;
  forwardBias: number;
  yOffset?: number;
  flipX: boolean;
  canOcclude: boolean;
  sitsOnWater: boolean;
  showGroundShadow: boolean;
  shadowScaleX: number;
  shadowScaleZ: number;
  contactShadow?: ContactShadowSpec;
  elongatedDepthSort?: boolean;
}

function isOrientedFenceAsset(assetId: string): boolean {
  return assetId === 'struct-fence-wood' || assetId === 'struct-fence-broken';
}

function isEdgeOnToFixedCamera(rotation: ObjectRotation): boolean {
  return rotation % 180 === 45;
}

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
 * Renderizado HD-2D de objetos (`PlacedObject`) en cámara isométrica diagonal fija (45°):
 * - `structure`: plataformas transitables multicapa sobre agua (muelles y puentes) con
 *   cubierta inferior + pilotes/barandas en profundidad real respecto al personaje.
 * - `billboard`: sprites 2D Soft Pixel Art con iluminación dinámica de Three.js, sombras
 *   proyectadas y transparencia automática por oclusión (~0.4) cuando el personaje pasa detrás.
 * - `tile`: elementos planos sobre el suelo (parcelas de Tierra Arada).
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
      isOrientedPlane: boolean;
    }
  >();
  private hoveredUid: string | null = null;
  private hoveredTone: ObjectHoverTone = 'select';
  private hoverOutlineBillboard: THREE.Mesh | null = null;
  private hoverOutlineIsOriented = false;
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

  private readonly materialByAsset = new Map<string, THREE.MeshLambertMaterial>();
  private readonly depthMaterialByAsset = new Map<string, THREE.MeshDepthMaterial>();
  private readonly distanceMaterialByAsset = new Map<string, THREE.MeshDistanceMaterial>();
  private readonly facingMeshes: THREE.Mesh[] = [];
  private readonly occluders: OccluderEntry[] = [];
  private readonly elongatedDepthProps: ElongatedDepthEntry[] = [];
  private readonly animatedCampfires: AnimatedCampfireEntry[] = [];
  private readonly lanternLights: LanternLightEntry[] = [];
  private readonly ambientLightsGroup = new THREE.Group();
  private readonly warmHaloTexture: THREE.CanvasTexture;
  private readonly contactRectShadowTexture: THREE.CanvasTexture;
  private readonly contactRectShadowMaterials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly tmpProjVec = new THREE.Vector3();
  private readonly tmpProjTop = new THREE.Vector3();
  private readonly tmpProjRight = new THREE.Vector3();
  private currentCameraYaw = FIXED_ISOMETRIC_YAW_RAD;
  private activeMapRef: MapDocument | null = null;

  constructor(textureCache: EditorTextureCache, pixelPalette: PixelMaterialPalette) {
    this.textureCache = textureCache;
    this.pixelPalette = pixelPalette;

    this.uprightGeometry = new THREE.PlaneGeometry(1, 1);
    this.uprightGeometry.translate(0, 0.5, 0);
    // Inclinamos suavemente las normales hacia arriba (técnica HD-2D) para que los sprites
    // reciban la iluminación solar/hemisférica dinámica al mismo brillo cálido que el suelo.
    const normalAttr = this.uprightGeometry.getAttribute('normal');
    const tiltedNormal = new THREE.Vector3(0, 0.72, 0.69).normalize();
    for (let i = 0; i < normalAttr.count; i += 1) {
      normalAttr.setXYZ(i, tiltedNormal.x, tiltedNormal.y, tiltedNormal.z);
    }
    normalAttr.needsUpdate = true;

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
    this.group.add(this.ambientLightsGroup);
    this.group.add(this.selectionGroup);
    this.group.add(this.hoverOutlineGroup);
    this.group.add(this.cursorGroup);
    this.group.add(this.triCursorGroup);
    this.group.add(this.ghostGroup);
    this.group.add(this.carriedGroupRoot);

    this.warmHaloTexture = this.createWarmGroundHaloTexture();
    this.contactRectShadowTexture = this.createContactRectShadowTexture();
  }

  public getRenderedObjectNode(uid: string): THREE.Object3D | null {
    return this.renderedByUid.get(uid)?.node ?? null;
  }

  public rebuild(map: MapDocument): void {
    this.activeMapRef = map;
    this.clearHoverOutline();
    this.clearOccluders();
    this.clearAmbientProps();
    this.renderedByUid.clear();
    this.clearStructures();
    this.objectsGroup.clear();
    this.facingMeshes.length = 0;
    this.elongatedDepthProps.length = 0;

    const sinYaw = Math.sin(this.currentCameraYaw);
    const cosYaw = Math.cos(this.currentCameraYaw);

    for (const placed of map.objects) {
      const asset = getAssetById(placed.assetId);
      if (!asset) continue;

      const span = getRotatedFootprint(placed.footprint, placed.rotation);
      const center = footprintCenterToWorld(placed.x, placed.y, span.width, span.height);
      const rotRad = -(placed.rotation * Math.PI) / 180;
      const tileElevY = getElevationYAt(map, Math.floor(center.x), Math.floor(center.z));

      // 1. Estructuras multicapa transitables sobre agua (muelles/puentes) o cerca diagonal de canto (45°/225°)
      const needs3DStructure =
        asset.renderStyle === 'structure' ||
        (isOrientedFenceAsset(asset.id) && isEdgeOnToFixedCamera(placed.rotation));
      if (needs3DStructure) {
        const model = buildStructureModel(asset.id, this.pixelPalette);
        if (model) {
          model.position.set(center.x, tileElevY, center.z);
          model.rotation.y = rotRad;

          if (isOrientedFenceAsset(asset.id) && placed.rotation % 90 === 45) {
            model.scale.set(Math.SQRT2, 1, 1);
          }
          model.userData.placedUid = placed.uid;
          this.structuresGroup.add(model);
          this.renderedByUid.set(placed.uid, {
            node: model,
            asset,
            isBillboard: false,
            isFlat: false,
            isOrientedPlane: false,
          });
          continue;
        }
      }

      const material = this.getOrCreateSpriteMaterial(asset);
      const depthMaterial = this.getOrCreateSpriteDepthMaterial(asset);
      const distanceMaterial = this.getOrCreateSpriteDistanceMaterial(asset);

      // 2. Props planos sobre suelo (ej. parcelas de Tierra Arada)
      if (asset.renderStyle === 'tile') {
        const terrainId = getTerrainAt(map, placed.x, placed.y);
        const isFarmPlot = Boolean(asset.canHostCrops);
        const surfaceY =
          tileElevY +
          (isWaterTerrainId(terrainId)
            ? WATER_SURFACE_Y + 0.015
            : isFarmPlot
              ? 0.018
              : 0.022);
        const tileScale = isFarmPlot ? 0.98 : 0.94;
        const flatMesh = new THREE.Mesh(this.flatGeometry, material);
        flatMesh.position.set(center.x, surfaceY, center.z);
        flatMesh.scale.set(span.width * tileScale, 1, span.height * tileScale);
        flatMesh.rotation.y = rotRad;
        flatMesh.receiveShadow = true;
        flatMesh.userData.placedUid = placed.uid;
        this.objectsGroup.add(flatMesh);
        this.renderedByUid.set(placed.uid, {
          node: flatMesh,
          asset,
          isBillboard: false,
          isFlat: true,
          isOrientedPlane: false,
        });
        continue;
      }

      // 3. Cercas en plano 2D Soft Pixel Art orientado a lo largo de la línea de cerca (0°/90°/135°/180°/270°/315°)
      if (isOrientedFenceAsset(asset.id)) {
        const fenceWidth = placed.rotation % 90 === 45 ? Math.SQRT2 : 1.06;
        const fenceHeight = 1.04;
        const fenceMesh = new THREE.Mesh(this.uprightGeometry, material);
        fenceMesh.position.set(center.x, tileElevY + 0.012, center.z);
        fenceMesh.scale.set(fenceWidth, fenceHeight, 1);
        fenceMesh.rotation.y = rotRad;
        fenceMesh.castShadow = true;
        fenceMesh.receiveShadow = false;
        fenceMesh.customDepthMaterial = depthMaterial;
        fenceMesh.customDistanceMaterial = distanceMaterial;
        fenceMesh.userData.placedUid = placed.uid;
        fenceMesh.userData.isBillboardPick = true;
        fenceMesh.userData.isGenerousPick = true;

        this.objectsGroup.add(fenceMesh);
        this.renderedByUid.set(placed.uid, {
          node: fenceMesh,
          asset,
          isBillboard: true,
          isFlat: false,
          isOrientedPlane: true,
        });
        continue;
      }

      // 4. Sprites 2D Soft Pixel Art en ángulo isométrico diagonal fijo (árboles, arbustos, cabañas, cofres, rocas, etc.)
      const spec = this.computeFixedIsoSpriteSpec(asset, span, placed.rotation);
      const terrainId = getTerrainAt(map, placed.x, placed.y);
      const baseY =
        tileElevY +
        (spec.sitsOnWater && isWaterTerrainId(terrainId)
          ? WATER_SURFACE_Y
          : isWaterTerrainId(terrainId)
            ? WATER_SURFACE_Y
            : 0);

      if (spec.showGroundShadow) {
        const shadowMesh = new THREE.Mesh(this.shadowGeometry, this.shadowMaterial);
        shadowMesh.position.set(center.x, baseY + 0.012, center.z);
        shadowMesh.scale.set(spec.shadowScaleX, 1, spec.shadowScaleZ);
        this.objectsGroup.add(shadowMesh);
      } else if (spec.contactShadow && !spec.sitsOnWater) {
        const contactMat = this.getOrCreateContactShadowMaterial(spec.contactShadow.opacity);
        const contactMesh = new THREE.Mesh(this.flatGeometry, contactMat);
        contactMesh.position.set(
          center.x - sinYaw * spec.contactShadow.backOffset,
          baseY + 0.012,
          center.z - cosYaw * spec.contactShadow.backOffset
        );
        contactMesh.scale.set(spec.contactShadow.scaleX, 1, spec.contactShadow.scaleZ);
        this.objectsGroup.add(contactMesh);
      }

      const spriteX = center.x + sinYaw * spec.forwardBias;
      const spriteZ = center.z + cosYaw * spec.forwardBias;

      // Fogata animada (4 frames 4×1 con PointLight parpadeante y halo cálido en el suelo)
      if (asset.id === 'prop-campfire') {
        const sheetBase = this.textureCache.getTexture(CAMPFIRE_SHEET_URL);
        const sheetTex = sheetBase.clone();
        sheetTex.colorSpace = THREE.SRGBColorSpace;
        sheetTex.magFilter = THREE.NearestFilter;
        sheetTex.minFilter = THREE.NearestFilter;
        sheetTex.generateMipmaps = false;
        sheetTex.repeat.set(0.25, 1);
        sheetTex.offset.set(0, 0);
        sheetTex.needsUpdate = true;

        const fireMat = new THREE.MeshBasicMaterial({
          map: sheetTex,
          color: 0xffffff,
          transparent: true,
          alphaTest: 0.4,
          side: THREE.DoubleSide,
        });
        const fireMesh = new THREE.Mesh(this.uprightGeometry, fireMat);
        fireMesh.position.set(spriteX, baseY + 0.01, spriteZ);
        fireMesh.scale.set(spec.width, spec.height, 1);
        fireMesh.rotation.y = this.currentCameraYaw;
        fireMesh.userData.placedUid = placed.uid;
        fireMesh.userData.isBillboardPick = true;
        fireMesh.userData.isGenerousPick = true;
        fireMesh.userData.ownedAmbientMaterial = true;

        // Centramos la luz y el halo justo en el corazón del anillo de piedras (evitando el efecto flotante)
        const fireCoreX = spriteX - sinYaw * 0.26;
        const fireCoreZ = spriteZ - cosYaw * 0.26;

        const haloMat = new THREE.MeshBasicMaterial({
          map: this.warmHaloTexture,
          color: 0xffa94d,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloMesh = new THREE.Mesh(this.flatGeometry, haloMat);
        haloMesh.position.set(fireCoreX, baseY + 0.018, fireCoreZ);
        haloMesh.scale.set(3.2, 1, 3.2);

        const fireLight = new THREE.PointLight(0xffa448, 4.8, 10.5, 1.65);
        fireLight.position.set(fireCoreX, baseY + 0.92, fireCoreZ);
        fireLight.castShadow = false;
        fireLight.shadow.mapSize.set(1024, 1024);
        fireLight.shadow.camera.near = 0.25;
        fireLight.shadow.camera.far = 10.5;
        fireLight.shadow.bias = -0.0012;
        fireLight.shadow.normalBias = 0.015;
        fireLight.shadow.radius = 2.0;

        this.ambientLightsGroup.add(haloMesh, fireLight);
        this.objectsGroup.add(fireMesh);
        this.facingMeshes.push(fireMesh);
        this.renderedByUid.set(placed.uid, {
          node: fireMesh,
          asset,
          isBillboard: true,
          isFlat: false,
          isOrientedPlane: false,
        });
        this.animatedCampfires.push({
          texture: sheetTex,
          light: fireLight,
          haloMat,
          haloMesh,
          baseIntensity: 4.8,
          phaseOffset: (placed.x * 1.7 + placed.y * 2.3) % 6.28,
          seqIndex: 0,
          frameTimer: 0,
        });
        continue;
      }

      const spriteY = baseY + 0.014 + (spec.yOffset ?? 0);
      const spriteMesh = new THREE.Mesh(this.uprightGeometry, material);
      spriteMesh.position.set(spriteX, spriteY, spriteZ);
      spriteMesh.scale.set(spec.flipX ? -spec.width : spec.width, spec.height, 1);
      spriteMesh.rotation.y = this.currentCameraYaw;
      spriteMesh.castShadow = !spec.sitsOnWater;
      spriteMesh.receiveShadow = false;
      spriteMesh.customDepthMaterial = depthMaterial;
      spriteMesh.customDistanceMaterial = distanceMaterial;
      spriteMesh.userData.placedUid = placed.uid;
      spriteMesh.userData.isBillboardPick = true;
      if (asset.category !== 'arboles') {
        spriteMesh.userData.isGenerousPick = true;
      }

      this.objectsGroup.add(spriteMesh);
      this.facingMeshes.push(spriteMesh);
      this.renderedByUid.set(placed.uid, {
        node: spriteMesh,
        asset,
        isBillboard: true,
        isFlat: false,
        isOrientedPlane: false,
      });

      if (spec.elongatedDepthSort) {
        this.elongatedDepthProps.push({
          mesh: spriteMesh,
          baseX: spriteX,
          baseY: spriteY,
          baseZ: spriteZ,
          minX: placed.x,
          maxX: placed.x + span.width,
          minZ: placed.y,
          maxZ: placed.y + span.height,
        });
      }

      if (asset.id === 'prop-lantern-post' || asset.id === 'struct-tree-refuge-repaired') {
        const isTree = asset.id === 'struct-tree-refuge-repaired';
        const lightY = isTree ? baseY + 1.8 : baseY + 1.45;
        const light = new THREE.PointLight(0xffbe66, isTree ? 1.5 : 1.8, isTree ? 9.5 : 7.5, 1.5);
        light.position.set(center.x + (isTree ? 1.2 : 0), lightY, center.z + (isTree ? 1.2 : 0));
        light.castShadow = false;
        light.shadow.mapSize.set(512, 512);
        light.shadow.camera.near = 0.25;
        light.shadow.camera.far = isTree ? 9.5 : 7.5;
        light.shadow.bias = -0.0018;
        light.shadow.normalBias = 0.03;
        light.shadow.radius = 2.2;

        const haloMat = new THREE.MeshBasicMaterial({
          map: this.warmHaloTexture,
          color: 0xffc870,
          transparent: true,
          opacity: isTree ? 0.14 : 0.18,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(this.flatGeometry, haloMat);
        halo.position.set(center.x, baseY + 0.022, center.z);
        halo.scale.set(isTree ? 5.2 : 2.8, 1, isTree ? 5.2 : 2.8);
        this.ambientLightsGroup.add(halo, light);
        this.lanternLights.push({
          light,
          haloMat,
          phaseOffset: (placed.x * 1.1 + placed.y * 0.9) % 6.28,
        });
      }

      if (spec.canOcclude) {
        this.occluders.push({
          mesh: spriteMesh,
          baseMaterial: material,
          fadeMaterial: null,
          worldX: spriteX,
          worldY: spriteY,
          worldZ: spriteZ,
          width: spec.width,
          height: spec.height,
          opacity: 1,
        });
      }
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
    if (this.hoverOutlineBillboard && !this.hoverOutlineIsOriented) {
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
   * Anima las fogatas (spritesheet 4 frames ~7 FPS + PointLight con parpadeo + halo cálido)
   * y el pulso suave de faroles en cada fotograma.
   */
  public updateAmbientProps(
    elapsedSec: number,
    dtSec: number,
    focusX?: number,
    focusZ?: number
  ): void {
    const safeDt = Math.max(0, Math.min(dtSec, 0.1));
    for (let i = 0; i < this.animatedCampfires.length; i += 1) {
      const cf = this.animatedCampfires[i];
      cf.frameTimer += safeDt;
      const jitter = Math.sin(elapsedSec * 3.1 + cf.phaseOffset) * 0.015;
      if (cf.frameTimer >= CAMPFIRE_BASE_FRAME_SEC + jitter) {
        cf.frameTimer = 0;
        cf.seqIndex = (cf.seqIndex + 1) % CAMPFIRE_FRAME_SEQUENCE.length;
        const col = CAMPFIRE_FRAME_SEQUENCE[cf.seqIndex];
        cf.texture.offset.x = col * 0.25;
      }

      const t = elapsedSec + cf.phaseOffset;
      const flicker = Math.sin(t * 7.3) * 0.14 + Math.sin(t * 13.1) * 0.09;
      cf.light.intensity = Math.max(1.4, cf.baseIntensity + flicker * 1.15);
      cf.haloMat.opacity = Math.max(0.08, 0.13 + flicker * 0.1);
      const pulseScale = 3.2 + flicker * 0.22;
      cf.haloMesh.scale.set(pulseScale, 1, pulseScale);
    }

    for (let i = 0; i < this.lanternLights.length; i += 1) {
      const lan = this.lanternLights[i];
      const wave = Math.sin((elapsedSec + lan.phaseOffset) * 3.4) * 0.08;
      lan.light.intensity = 1.65 + wave;
      lan.haloMat.opacity = 0.16 + wave * 0.12;
    }

    // Activar sombras radiales por silueta únicamente en las 2 luces puntuales más cercanas al jugador
    if (
      typeof focusX === 'number' &&
      typeof focusZ === 'number' &&
      (this.animatedCampfires.length > 0 || this.lanternLights.length > 0)
    ) {
      const MAX_SHADOW_POINT_LIGHTS = 2;
      const MAX_SHADOW_DIST_SQ = 12 * 12;
      const candidates: { light: THREE.PointLight; distSq: number }[] = [];

      for (let i = 0; i < this.animatedCampfires.length; i += 1) {
        const l = this.animatedCampfires[i].light;
        const dx = l.position.x - focusX;
        const dz = l.position.z - focusZ;
        candidates.push({ light: l, distSq: dx * dx + dz * dz });
      }
      for (let i = 0; i < this.lanternLights.length; i += 1) {
        const l = this.lanternLights[i].light;
        const dx = l.position.x - focusX;
        const dz = l.position.z - focusZ;
        candidates.push({ light: l, distSq: dx * dx + dz * dz });
      }

      candidates.sort((a, b) => a.distSq - b.distSq);
      for (let i = 0; i < candidates.length; i += 1) {
        const shouldCast = i < MAX_SHADOW_POINT_LIGHTS && candidates[i].distSq <= MAX_SHADOW_DIST_SQ;
        if (candidates[i].light.castShadow !== shouldCast) {
          candidates[i].light.castShadow = shouldCast;
        }
      }
    }
  }

  /**
   * Resuelve profundidad entre el personaje y props alargados (2×1 / 1×2 como cofres y troncos)
   * usando desplazamiento paralelo a lo largo del rayo ortográfico `(+t, +t, +t)`:
   * - Cero desplazamiento visual en pantalla (0 px).
   * - Cero cortes verticales porque ambos planos permanecen paralelos a la cámara (45°).
   * Devuelve el desplazamiento `t >= 0` a aplicar sobre `PlayerCharacterMesh.setOrthoDepthNudge(t)`.
   */
  public resolveElongatedPropDepthBias(
    playerX: number,
    playerY: number,
    playerZ: number
  ): number {
    let playerNudge = 0;
    const playerDepth = playerX + playerY + playerZ;

    for (let i = 0; i < this.elongatedDepthProps.length; i += 1) {
      const entry = this.elongatedDepthProps[i];
      const cx = (entry.minX + entry.maxX) * 0.5;
      const cz = (entry.minZ + entry.maxZ) * 0.5;

      if (Math.abs(playerX - cx) > 3.2 || Math.abs(playerZ - cz) > 3.2) {
        if (entry.mesh.position.x !== entry.baseX) {
          entry.mesh.position.set(entry.baseX, entry.baseY, entry.baseZ);
        }
        continue;
      }

      const propDepth = entry.baseX + entry.baseY + entry.baseZ;
      const isPlayerInFront =
        (playerX >= entry.maxX - 0.08 && playerZ >= entry.minZ - 0.55) ||
        (playerZ >= entry.maxZ - 0.08 && playerX >= entry.minX - 0.55);
      const isPlayerBehind =
        !isPlayerInFront &&
        ((playerX <= entry.minX + 0.08 && playerZ <= entry.maxZ + 0.55) ||
          (playerZ <= entry.minZ + 0.08 && playerX <= entry.maxX + 0.55));

      let propNudge = 0;
      if (isPlayerInFront) {
        if (propDepth >= playerDepth - 0.1) {
          const needed = Math.min(0.45, (propDepth - playerDepth + 0.16) / 3);
          if (needed > playerNudge) {
            playerNudge = needed;
          }
        }
      } else if (isPlayerBehind) {
        if (playerDepth >= propDepth - 0.1) {
          propNudge = Math.min(0.45, (playerDepth - propDepth + 0.16) / 3);
        }
      }

      entry.mesh.position.set(
        entry.baseX + propNudge,
        entry.baseY + propNudge,
        entry.baseZ + propNudge
      );
    }

    return playerNudge;
  }

  /**
   * Baja suavemente la opacidad a ~0.4 cuando el personaje queda oculto por detrás
   * de una estructura alta (cabaña) o un árbol frondoso, manteniendo legibilidad total.
   */
  public updatePlayerOcclusion(
    playerX: number,
    playerY: number,
    playerZ: number,
    camera: THREE.Camera,
    dtSec: number
  ): void {
    if (this.occluders.length === 0) return;
    const safeDt = Math.max(0.001, Math.min(dtSec, 0.1));
    const lerpAlpha = 1 - Math.exp(-OCCLUSION_LERP_RATE * safeDt);

    const sinYaw = Math.sin(this.currentCameraYaw);
    const cosYaw = Math.cos(this.currentCameraYaw);
    const playerDepth = playerX * sinYaw + playerZ * cosYaw;

    this.tmpProjVec.set(playerX, playerY + 0.72, playerZ).project(camera);
    const playerNdcX = this.tmpProjVec.x;
    const playerNdcY = this.tmpProjVec.y;

    for (let i = 0; i < this.occluders.length; i += 1) {
      const occ = this.occluders[i];
      const objDepth = occ.worldX * sinYaw + occ.worldZ * cosYaw;
      let isOccluding = false;

      if (
        objDepth > playerDepth + 0.12 &&
        Math.abs(occ.worldX - playerX) < occ.width * 1.4 + 2.5 &&
        Math.abs(occ.worldZ - playerZ) < occ.width * 1.4 + 2.5
      ) {
        this.tmpProjVec.set(occ.worldX, occ.worldY, occ.worldZ).project(camera);
        this.tmpProjTop.set(occ.worldX, occ.worldY + occ.height, occ.worldZ).project(camera);
        this.tmpProjRight
          .set(
            occ.worldX + cosYaw * (occ.width * 0.5),
            occ.worldY + occ.height * 0.5,
            occ.worldZ - sinYaw * (occ.width * 0.5)
          )
          .project(camera);

        const baseNdcX = this.tmpProjVec.x;
        const baseNdcY = this.tmpProjVec.y;
        const topNdcY = this.tmpProjTop.y;
        const halfNdcW = Math.abs(this.tmpProjRight.x - baseNdcX) * 0.84;

        if (
          Math.abs(playerNdcX - baseNdcX) <= halfNdcW &&
          playerNdcY >= baseNdcY - 0.03 &&
          playerNdcY <= topNdcY
        ) {
          isOccluding = true;
        }
      }

      const targetOpacity = isOccluding ? OCCLUSION_TARGET_OPACITY : 1;
      if (Math.abs(occ.opacity - targetOpacity) < 0.004 && targetOpacity === 1) {
        if (occ.mesh.material !== occ.baseMaterial) {
          occ.mesh.material = occ.baseMaterial;
          occ.mesh.renderOrder = 0;
        }
        occ.opacity = 1;
        continue;
      }

      occ.opacity += (targetOpacity - occ.opacity) * lerpAlpha;
      if (occ.opacity >= 0.992 && !isOccluding) {
        occ.opacity = 1;
        occ.mesh.material = occ.baseMaterial;
        occ.mesh.renderOrder = 0;
      } else {
        if (!occ.fadeMaterial) {
          const cloned = occ.baseMaterial.clone();
          cloned.transparent = true;
          cloned.depthWrite = false;
          cloned.alphaTest = 0.15;
          occ.fadeMaterial = cloned;
        }
        occ.fadeMaterial.opacity = occ.opacity;
        if (occ.mesh.material !== occ.fadeMaterial) {
          occ.mesh.material = occ.fadeMaterial;
          occ.mesh.renderOrder = 4;
        }
      }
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
      let isGenerousPick = false;

      while (node && node !== this.group) {
        if (typeof node.userData.placedUid === 'string') {
          foundUid = node.userData.placedUid;
          isBillboard = Boolean(node.userData.isBillboardPick);
          isGenerousPick = Boolean(node.userData.isGenerousPick);
          break;
        }
        node = node.parent;
      }

      if (!foundUid) continue;

      // En sprites 2D, ignoramos las esquinas transparentes del quad
      // para evitar robar clics al terreno vacío adyacente.
      if (isBillboard && hit.uv) {
        const u = hit.uv.x;
        const v = hit.uv.y;
        const rx = isGenerousPick ? 0.45 : 0.34;
        const ry = isGenerousPick ? 0.47 : 0.44;
        const dx = (u - 0.5) / rx;
        const dy = (v - 0.48) / ry;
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

      const outlineGeo =
        record.node instanceof THREE.Mesh ? record.node.geometry : this.uprightGeometry;
      const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
      outlineMesh.position.copy(record.node.position);
      outlineMesh.scale.copy(record.node.scale);
      outlineMesh.rotation.y = record.isOrientedPlane ? record.node.rotation.y : this.currentCameraYaw;
      outlineMesh.userData.ownedHoverMaterial = true;
      this.hoverOutlineGroup.add(outlineMesh);
      this.hoverOutlineBillboard = outlineMesh;
      this.hoverOutlineIsOriented = record.isOrientedPlane;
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
    this.hoverOutlineIsOriented = false;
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
          if (isOrientedFenceAsset(entry.asset.id)) {
            const fenceWidth = entry.rotation % 90 === 45 ? Math.SQRT2 : 1.06;
            sprite.position.set(localCenter.x, 0, localCenter.z);
            sprite.scale.set(fenceWidth, 1.04, 1);
            sprite.rotation.y = rotRad;
          } else {
            const spec = this.computeFixedIsoSpriteSpec(entry.asset, span, entry.rotation);
            sprite.position.set(localCenter.x, 0, localCenter.z);
            sprite.scale.set(spec.flipX ? -spec.width : spec.width, spec.height, 1);
            sprite.rotation.y = this.currentCameraYaw;
            this.carriedFacingMeshes.push(sprite);
          }
          sprite.userData.ownedCarryMaterial = true;
          sprite.userData.isCarrySprite = true;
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
    const elevY = this.activeMapRef ? getElevationYAt(this.activeMapRef, tile.x, tile.y) : 0;
    this.cursorGroup.position.set(center.x, elevY, center.z);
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

    const elevY = this.activeMapRef ? getElevationYAt(this.activeMapRef, tile.x, tile.y) : 0;
    this.triCursorGroup.position.set(tile.x + 0.5, elevY, tile.y + 0.5);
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
    const elevY = this.activeMapRef ? getElevationYAt(this.activeMapRef, tile.x, tile.y) : 0;
    this.triCursorGroup.visible = false;
    this.cursorGroup.position.set(center.x, elevY, center.z);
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
        const spec = this.computeFixedIsoSpriteSpec(asset, span, rotation);
        sprite.scale.set(spec.flipX ? -spec.width : spec.width, spec.height, 1);
        this.ghostNode = sprite;
        this.ghostIsBillboard = true;
        this.ghostIsFlat = false;
      }

      this.ghostContentGroup.add(this.ghostNode);
    }

    if (this.ghostNode) {
      const isCarry = mode === 'carry';
      this.ghostGroup.position.set(center.x, elevY, center.z);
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
        if (isOrientedFenceAsset(asset.id)) {
          const fenceWidth = rotation % 90 === 45 ? Math.SQRT2 : 1.06;
          this.ghostNode.scale.set(fenceWidth, 1.04, 1);
          this.ghostNode.rotation.set(0, -(rotation * Math.PI) / 180, 0);
        } else {
          const spec = this.computeFixedIsoSpriteSpec(asset, span, rotation);
          this.ghostNode.scale.set(spec.flipX ? -spec.width : spec.width, spec.height, 1);
          this.ghostNode.rotation.set(0, this.currentCameraYaw, 0);
        }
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
    this.clearOccluders();
    this.clearAmbientProps();
    this.warmHaloTexture.dispose();
    this.contactRectShadowTexture.dispose();
    for (const mat of this.contactRectShadowMaterials.values()) {
      mat.dispose();
    }
    this.contactRectShadowMaterials.clear();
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
    this.elongatedDepthProps.length = 0;

    for (const mat of this.materialByAsset.values()) {
      mat.dispose();
    }
    this.materialByAsset.clear();

    for (const depthMat of this.depthMaterialByAsset.values()) {
      depthMat.dispose();
    }
    this.depthMaterialByAsset.clear();

    for (const distMat of this.distanceMaterialByAsset.values()) {
      distMat.dispose();
    }
    this.distanceMaterialByAsset.clear();
    this.elongatedDepthProps.length = 0;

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

  private createWarmGroundHaloTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        2,
        size / 2,
        size / 2,
        size / 2
      );
      grad.addColorStop(0, 'rgba(255, 224, 156, 1)');
      grad.addColorStop(0.45, 'rgba(255, 169, 77, 0.55)');
      grad.addColorStop(1, 'rgba(255, 159, 67, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Genera una textura de sombra de contacto (oclusión ambiental) con forma rectangular
   * suavizada en los bordes para asentar objetos isométricos rectos (cofres, cajones)
   * sobre el terreno sin usar óvalos artificiales.
   */
  private createContactRectShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      const half = size * 0.5;
      const coreHalf = size * 0.34;
      const cornerRadius = size * 0.09;
      const feather = size * 0.14;

      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const dx = Math.max(0, Math.abs(x + 0.5 - half) - (coreHalf - cornerRadius));
          const dy = Math.max(0, Math.abs(y + 0.5 - half) - (coreHalf - cornerRadius));
          const dist = Math.hypot(dx, dy) - cornerRadius;
          const t = Math.max(0, Math.min(1, 1 - dist / feather));
          // Curva suave (smoothstep) para fundirse con el pasto/tierra sin borde duro
          const alpha = t * t * (3 - 2 * t);
          const idx = (y * size + x) * 4;
          data[idx] = 27;
          data[idx + 1] = 16;
          data[idx + 2] = 12;
          data[idx + 3] = Math.round(alpha * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private getOrCreateContactShadowMaterial(opacity: number): THREE.MeshBasicMaterial {
    const key = Math.round(opacity * 100);
    const existing = this.contactRectShadowMaterials.get(key);
    if (existing) return existing;

    const mat = new THREE.MeshBasicMaterial({
      map: this.contactRectShadowTexture,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.contactRectShadowMaterials.set(key, mat);
    return mat;
  }

  private clearAmbientProps(): void {
    for (const cf of this.animatedCampfires) {
      cf.texture.dispose();
      cf.haloMat.dispose();
    }
    this.animatedCampfires.length = 0;

    for (const lan of this.lanternLights) {
      lan.haloMat.dispose();
    }
    this.lanternLights.length = 0;

    this.objectsGroup.traverse((child) => {
      if (child instanceof THREE.Mesh && child.userData.ownedAmbientMaterial) {
        if (child.material instanceof THREE.Material) {
          child.material.dispose();
        }
      }
    });
    this.ambientLightsGroup.clear();
  }

  private clearOccluders(): void {
    for (let i = 0; i < this.occluders.length; i += 1) {
      this.occluders[i].fadeMaterial?.dispose();
    }
    this.occluders.length = 0;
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

  private computeFixedIsoSpriteSpec(
    asset: AssetDefinition,
    span: TileFootprint,
    _rotation: ObjectRotation
  ): FixedIsoSpriteSpec {
    switch (asset.id) {
      case 'struct-tree-refuge-abandoned':
      case 'struct-tree-refuge-repaired':
        return {
          width: 10.6,
          height: 13.2,
          forwardBias: 0.4,
          yOffset: -0.14,
          flipX: false,
          canOcclude: true,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: span.width * 1.18,
          shadowScaleZ: span.height * 1.05,
        };
      case 'prop-campfire':
        return {
          width: 1.48,
          height: 1.48,
          forwardBias: 0,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 1.15,
          shadowScaleZ: 0.95,
        };
      case 'prop-lantern-post':
        return {
          width: 1.85,
          height: 1.85,
          forwardBias: 0.08,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.62,
          shadowScaleZ: 0.56,
        };
      case 'res-stump-axe':
        return {
          width: 1.32,
          height: 1.32,
          forwardBias: 0.1,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.9,
          shadowScaleZ: 0.78,
        };
      case 'res-meteor-pebbles':
        return {
          width: 1.18,
          height: 1.18,
          forwardBias: 0.08,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.86,
          shadowScaleZ: 0.72,
        };
      case 'struct-cabin-ruined':
      case 'struct-cabin-ruined-alt':
        return {
          width: 5.15,
          height: 5.15,
          forwardBias: 0.62,
          flipX: false,
          canOcclude: true,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: span.width * 0.92,
          shadowScaleZ: span.height * 0.88,
        };
      case 'struct-chest-wood-mossy': {
        const alongX = span.width >= span.height;
        return {
          width: 1.92,
          height: 1.92 * FORESHORTEN_COMPENSATION,
          forwardBias: 0.22,
          yOffset: -0.09,
          flipX: alongX,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: span.width * 0.8,
          shadowScaleZ: span.height * 0.72,
          contactShadow: {
            scaleX: span.width * 0.96,
            scaleZ: span.height * 0.9,
            backOffset: 0.68,
            opacity: 0.42,
          },
          elongatedDepthSort: true,
        };
      }
      case 'res-log-mossy': {
        const alongX = span.width >= span.height;
        return {
          width: 2.02,
          height: 2.02 * FORESHORTEN_COMPENSATION,
          forwardBias: 0.18,
          yOffset: -0.04,
          flipX: alongX,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: span.width * 0.8,
          shadowScaleZ: span.height * 0.68,
          contactShadow: {
            scaleX: span.width * 0.9,
            scaleZ: span.height * 0.78,
            backOffset: 0.56,
            opacity: 0.34,
          },
          elongatedDepthSort: true,
        };
      }
      case 'res-crate-wood':
        return {
          width: 1.2,
          height: 1.2 * FORESHORTEN_COMPENSATION,
          forwardBias: 0.14,
          yOffset: -0.04,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.82,
          shadowScaleZ: 0.76,
          contactShadow: {
            scaleX: span.width * 0.88,
            scaleZ: span.height * 0.88,
            backOffset: 0.34,
            opacity: 0.36,
          },
        };
      case 'res-rock-mossy':
        return {
          width: 1.32,
          height: 1.32,
          forwardBias: 0.12,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.9,
          shadowScaleZ: 0.78,
        };
      case 'res-stump':
        return {
          width: 1.16,
          height: 1.16,
          forwardBias: 0.1,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.82,
          shadowScaleZ: 0.72,
        };
      case 'plant-bush-lush':
      case 'plant-bush-flowers':
      case 'plant-bush-berries':
        return {
          width: 1.42,
          height: 1.42,
          forwardBias: 0.12,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.92,
          shadowScaleZ: 0.8,
        };
      case 'plant-reeds':
        return {
          width: 1.48,
          height: 1.48,
          forwardBias: 0.08,
          flipX: false,
          canOcclude: false,
          sitsOnWater: true,
          showGroundShadow: false,
          shadowScaleX: 0.75,
          shadowScaleZ: 0.65,
        };
      case 'plant-lilypad':
        return {
          width: 1.14,
          height: 1.14,
          forwardBias: 0,
          flipX: false,
          canOcclude: false,
          sitsOnWater: true,
          showGroundShadow: false,
          shadowScaleX: 0.8,
          shadowScaleZ: 0.8,
        };
      case 'plant-wildflowers':
        return {
          width: 1.14,
          height: 1.14,
          forwardBias: 0.06,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.7,
          shadowScaleZ: 0.6,
        };
      case 'farm-sprouts':
        return {
          width: 1.06,
          height: 1.06,
          forwardBias: 0.04,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.72,
          shadowScaleZ: 0.64,
        };
      case 'struct-plot-stake':
        return {
          width: 0.96,
          height: 0.96,
          forwardBias: 0.06,
          flipX: false,
          canOcclude: false,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: 0.48,
          shadowScaleZ: 0.44,
        };
      default: {
        const size = this.computeBillboardSize(asset, span);
        return {
          width: size.width,
          height: size.height,
          forwardBias: 0,
          yOffset: asset.category === 'arboles' ? -0.08 : 0,
          flipX: false,
          canOcclude: (asset.heightTiles ?? 0) >= 1.5,
          sitsOnWater: false,
          showGroundShadow: false,
          shadowScaleX: span.width * 0.84,
          shadowScaleZ: span.height * 0.72,
        };
      }
    }
  }

  private getOrCreateSpriteMaterial(asset: AssetDefinition): THREE.MeshLambertMaterial {
    const cached = this.materialByAsset.get(asset.id);
    if (cached) return cached;

    const texture = asset.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : undefined;
    const material = new THREE.MeshLambertMaterial({
      map: texture ?? null,
      color: texture ? 0xffffff : new THREE.Color(asset.colorHint),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });

    this.materialByAsset.set(asset.id, material);
    return material;
  }

  private getOrCreateSpriteDepthMaterial(asset: AssetDefinition): THREE.MeshDepthMaterial {
    const cached = this.depthMaterialByAsset.get(asset.id);
    if (cached) return cached;

    const texture = asset.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : undefined;
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: texture ?? null,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });

    this.depthMaterialByAsset.set(asset.id, depthMat);
    return depthMat;
  }

  private getOrCreateSpriteDistanceMaterial(asset: AssetDefinition): THREE.MeshDistanceMaterial {
    const cached = this.distanceMaterialByAsset.get(asset.id);
    if (cached) return cached;

    const texture = asset.spriteUrl ? this.textureCache.getTexture(asset.spriteUrl) : undefined;
    const distMat = new THREE.MeshDistanceMaterial({
      map: texture ?? null,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });

    this.distanceMaterialByAsset.set(asset.id, distMat);
    return distMat;
  }
}
