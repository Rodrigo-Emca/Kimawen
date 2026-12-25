import * as THREE from 'three';
import type { CharacterFaceRig } from '../../core/characters';
import {
  computeDirectionalSpritePose,
  type IdleEmoteKind,
  type PlayerIdleEmoteState,
  type PlayerJumpState,
  type SpriteFacingState,
  type PlayerState,
} from '../../core/world';
import { DEFAULT_YAW_RAD, ISO_PITCH_RAD } from '../editor/camera-math';
import { PlayerEmoteVisuals } from './player-emotes';
import {
  DEFAULT_CHARACTER_FACE_RIG,
  EXPRESSION_COL_INDEX,
  buildCharacterExpressionTexture,
} from './player-face-expressions';
import { PlayerNameplate } from './player-nameplate';

const FORESHORTEN_COMPENSATION = 1 / Math.cos(ISO_PITCH_RAD);
const SHEET_COLS = 3;
const SHEET_ROWS = 3;

/**
 * Altura base del billboard del personaje (en tiles).
 * Con la compensación isométrica (1 / cos(35.26°)), el cuerpo ocupa ~1.18 tiles
 * y las astas alcanzan ~1.48 tiles, armonizando con cercas (0.8), cabaña (3.2) y árboles (2.4+).
 */
const DEFAULT_CHARACTER_SIZE_TILES = 1.56;
/** Compensa el margen inferior transparente de 10px/192px del spritesheet para apoyar los pies en la sombra. */
const GROUND_BASELINE_OFFSET_RATIO = 0.05;

/**
 * Proporciones del hitbox ovalado central (cabeza + torso) respecto al quad completo del sprite:
 * excluye márgenes transparentes, brazos, piernas, orejas/astas y el cartel de nombre para
 * no interferir con el clic sobre parcelas de cultivo u objetos adyacentes al personaje.
 */
export const PLAYER_HITBOX_WIDTH_RATIO = 0.24;
export const PLAYER_HITBOX_HEIGHT_RATIO = 0.44;
export const PLAYER_HITBOX_CENTER_Y_RATIO = 0.37;

export interface PlayerHitboxSpec {
  readonly width: number;
  readonly height: number;
  readonly centerY: number;
}

export function computePlayerHitboxSpec(
  baseWidth: number,
  baseHeight: number
): PlayerHitboxSpec {
  return {
    width: Math.round(baseWidth * PLAYER_HITBOX_WIDTH_RATIO * 1000) / 1000,
    height: Math.round(baseHeight * PLAYER_HITBOX_HEIGHT_RATIO * 1000) / 1000,
    centerY: Math.round(baseHeight * PLAYER_HITBOX_CENTER_Y_RATIO * 1000) / 1000,
  };
}

export const DEFAULT_CHARACTER_SPRITESHEET_URL =
  './assets/characters/vulpes-cervus/spritesheet.png';

export interface PlayerCharacterMeshOptions {
  spriteSheetUrl?: string;
  faceRig?: CharacterFaceRig;
  sizeTiles?: number;
  playerName?: string | null;
  showNameplate?: boolean;
}

/**
 * Personaje jugable Soft Pixel Art / HD-2D en Billboard direccional (estilo Octopath Traveler /
 * Ragnarok Online): un plano 2D orientado dinámicamente hacia la cámara horizontal (`Q`/`E`) que
 * selecciona automáticamente Frente, Costado (espejado izquierda/derecha) o Espalda según el
 * ángulo relativo entre la dirección del personaje y la cámara, animando reposo, caminata y carrera.
 */
export class PlayerCharacterMesh {
  public readonly group = new THREE.Group();

  private readonly billboardPivot = new THREE.Group();
  private readonly spriteMesh: THREE.Mesh;
  private readonly hitColliderMesh: THREE.Mesh;
  private readonly spriteMaterial: THREE.MeshLambertMaterial;
  private readonly spriteDepthMaterial: THREE.MeshDepthMaterial;
  private readonly spriteDistanceMaterial: THREE.MeshDistanceMaterial;
  private readonly shadowMesh: THREE.Mesh;
  private readonly shadowMaterial: THREE.MeshBasicMaterial;
  private readonly shadowTexture: THREE.CanvasTexture;
  private readonly emoteVisuals: PlayerEmoteVisuals;
  private readonly nameplate: PlayerNameplate;
  private readonly textureLoader = new THREE.TextureLoader();

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private spriteTexture: THREE.Texture | null = null;
  private expressionTexture: THREE.CanvasTexture | null = null;
  private faceRig: CharacterFaceRig = DEFAULT_CHARACTER_FACE_RIG;
  private usingExpressionMap = false;
  private lastExpressionCol = -1;
  private lastExpressionRow = -1;
  private currentIdleEmote: IdleEmoteKind = 'none';
  private disposed = false;

  private readonly baseWidth: number;
  private readonly baseHeight: number;
  private readonly groundOffsetY: number;

  private currentCameraYaw = DEFAULT_YAW_RAD;
  private lastFacing: SpriteFacingState | undefined;
  private lastAppliedRow = -1;
  private lastAppliedCol = -1;
  private idleTime = 0;

  constructor(options: PlayerCharacterMeshOptions = {}) {
    const sizeTiles = options.sizeTiles ?? DEFAULT_CHARACTER_SIZE_TILES;
    this.baseWidth = sizeTiles * FORESHORTEN_COMPENSATION;
    this.baseHeight = sizeTiles * FORESHORTEN_COMPENSATION;
    this.groundOffsetY = -this.baseHeight * GROUND_BASELINE_OFFSET_RATIO;

    // Sombra sutil de contacto suavizada bajo las botas (acompaña la sombra real por silueta)
    this.shadowTexture = this.createSoftContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(0.62, 0.62);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTexture,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    this.ownedGeometries.push(shadowGeo);
    this.ownedMaterials.push(shadowMat);
    this.shadowMaterial = shadowMat;
    this.shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowMesh.position.y = 0.02;
    this.group.add(this.shadowMesh);

    // Plano anclado en base-centro (y = 0 en los pies) con normales HD-2D inclinadas
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    planeGeo.translate(0, 0.5, 0);
    const normalAttr = planeGeo.getAttribute('normal');
    const tiltedNormal = new THREE.Vector3(0, 0.72, 0.69).normalize();
    for (let i = 0; i < normalAttr.count; i += 1) {
      normalAttr.setXYZ(i, tiltedNormal.x, tiltedNormal.y, tiltedNormal.z);
    }
    normalAttr.needsUpdate = true;
    this.ownedGeometries.push(planeGeo);

    this.spriteMaterial = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.46,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    this.spriteDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    this.spriteDistanceMaterial = new THREE.MeshDistanceMaterial({
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(
      this.spriteMaterial,
      this.spriteDepthMaterial,
      this.spriteDistanceMaterial
    );

    this.spriteMesh = new THREE.Mesh(planeGeo, this.spriteMaterial);
    this.spriteMesh.scale.set(this.baseWidth, this.baseHeight, 1);
    this.spriteMesh.position.y = this.groundOffsetY;
    this.spriteMesh.castShadow = true;
    this.spriteMesh.receiveShadow = false;
    this.spriteMesh.customDepthMaterial = this.spriteDepthMaterial;
    this.spriteMesh.customDistanceMaterial = this.spriteDistanceMaterial;
    this.spriteMesh.renderOrder = 2;

    // Hitbox ovalado invisible ceñido únicamente al centro de cabeza y torso (B-011)
    const hitboxSpec = computePlayerHitboxSpec(this.baseWidth, this.baseHeight);
    const hitboxGeo = new THREE.CircleGeometry(0.5, 16);
    const hitboxMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
      side: THREE.DoubleSide,
    });
    this.ownedGeometries.push(hitboxGeo);
    this.ownedMaterials.push(hitboxMat);
    this.hitColliderMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
    this.hitColliderMesh.scale.set(hitboxSpec.width, hitboxSpec.height, 1);
    this.hitColliderMesh.position.set(0, hitboxSpec.centerY, 0.02);

    this.emoteVisuals = new PlayerEmoteVisuals(this.baseHeight * 0.9);
    this.nameplate = new PlayerNameplate(this.baseHeight * 1.04);
    this.nameplate.setVisible(options.showNameplate ?? true);
    this.nameplate.setName(options.playerName ?? null);

    this.billboardPivot.add(this.spriteMesh);
    this.billboardPivot.add(this.hitColliderMesh);
    this.billboardPivot.add(this.emoteVisuals.group);
    this.billboardPivot.add(this.nameplate.mesh);
    this.group.add(this.billboardPivot);

    this.setSpriteSheet(
      options.spriteSheetUrl ?? DEFAULT_CHARACTER_SPRITESHEET_URL,
      options.faceRig
    );
  }

  public setPlayerName(name: string | null): void {
    this.nameplate.setName(name);
  }

  public setNameplateVisible(visible: boolean): void {
    this.nameplate.setVisible(visible);
  }

  public setHovered(hovered: boolean): void {
    this.nameplate.setHovered(hovered);
  }

  /**
   * Desplaza el billboard del personaje a lo largo del rayo ortográfico `(+t, +t, +t)` sin mover
   * ningún píxel en pantalla, resolviendo limpiamente la profundidad frente a props alargados 2×1 / 1×2.
   */
  public setOrthoDepthNudge(t: number): void {
    const safe = Math.max(0, Math.min(0.6, t));
    this.billboardPivot.position.set(safe, safe, safe);
  }

  public getHoverTargetMeshes(): THREE.Object3D[] {
    return [this.hitColliderMesh];
  }

  /**
   * Carga un spritesheet 3×3 (Fila 0: Frente, Fila 1: Costado derecho, Fila 2: Espalda;
   * Col 0: Reposo, Col 1: Paso A, Col 2: Paso B) con filtrado nítido Soft Pixel Art.
   */
  public setSpriteSheet(url: string, faceRig?: CharacterFaceRig): void {
    const prevTex = this.spriteTexture;
    const prevExpr = this.expressionTexture;
    this.faceRig = faceRig ?? DEFAULT_CHARACTER_FACE_RIG;
    this.expressionTexture = null;
    this.usingExpressionMap = false;
    this.lastExpressionCol = -1;
    this.lastExpressionRow = -1;

    const texture = this.textureLoader.load(url, (loaded) => {
      if (this.disposed || this.spriteTexture !== loaded) return;
      loaded.needsUpdate = true;
      const img = loaded.image as HTMLImageElement | undefined;
      if (img && img.naturalWidth > 0) {
        this.expressionTexture = buildCharacterExpressionTexture(img, this.faceRig);
      }
    });

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(1 / SHEET_COLS, 1 / SHEET_ROWS);
    texture.offset.set(0, (SHEET_ROWS - 1) / SHEET_ROWS);

    this.spriteTexture = texture;
    this.syncActiveSpriteTexture(texture);
    this.lastAppliedRow = -1;
    this.lastAppliedCol = -1;

    if (prevTex) {
      prevTex.dispose();
    }
    if (prevExpr) {
      prevExpr.dispose();
    }
  }

  /**
   * Sincroniza la orientación del billboard y su frame direccional cuando la cámara rota (`Q`/`E`),
   * incluso si el personaje está quieto en reposo.
   */
  public updateCameraYaw(cameraYawRad: number, state: PlayerState): void {
    this.currentCameraYaw = cameraYawRad;
    this.billboardPivot.rotation.y = cameraYawRad;
    this.applyDirectionalPose(state, this.currentIdleEmote);
  }

  public syncFromState(
    state: PlayerState,
    dtSec: number,
    cameraYawRad = this.currentCameraYaw,
    jumpState?: PlayerJumpState,
    idleEmote?: PlayerIdleEmoteState
  ): void {
    this.idleTime += dtSec;
    this.currentCameraYaw = cameraYawRad;

    this.group.position.set(state.x, state.y, state.z);
    this.billboardPivot.rotation.y = cameraYawRad;

    const jumpHeight = jumpState?.height ?? 0;
    const isJumping = Boolean(jumpState?.isJumping);
    const landingSquash = jumpState?.landingSquash ?? 0;
    const activeEmote: IdleEmoteKind =
      !state.isMoving && !isJumping ? (idleEmote?.activeEmote ?? 'none') : 'none';
    this.currentIdleEmote = activeEmote;
    const emoteT = idleEmote?.emoteElapsedSec ?? 0;

    const pose = this.applyDirectionalPose(state, activeEmote);
    const signX = pose.flipX ? -1 : 1;

    let offsetY = 0;
    let scaleXFactor = 1;
    let scaleYFactor = 1;
    let shadowScale = 1;
    let shadowOpacity = 0.18;

    if (isJumping) {
      // Arco vertical cosmético: ligero estiramiento al subir y sombra que se reduce en el suelo
      const velFactor = Math.max(-1, Math.min(1, (jumpState?.velocityY ?? 0) / 5.4));
      offsetY = jumpHeight;
      scaleXFactor = 1 - Math.max(0, velFactor) * 0.055;
      scaleYFactor = 1 + Math.max(0, velFactor) * 0.085;
      shadowScale = Math.max(0.54, 1 - jumpHeight * 0.65);
      shadowOpacity = Math.max(0.08, 0.18 * (1 - jumpHeight * 0.52));

      const sideLean =
        pose.row === 'side' ? (pose.flipX ? 1 : -1) * (state.isMoving ? 0.04 : 0.015) : 0;
      const tiltSettle = Math.min(1, dtSec * 16);
      this.spriteMesh.rotation.z += (sideLean - this.spriteMesh.rotation.z) * tiltSettle;
    } else if (state.isMoving) {
      const bounce = Math.abs(Math.sin(state.walkCycle)) * (state.isSprinting ? 0.08 : 0.04);
      const squash = Math.sin(state.walkCycle * 2) * (state.isSprinting ? 0.025 : 0.012);
      // Inclinación sutil hacia adelante SOLO en perfil lateral; de frente y de espaldas el torso
      // permanece erguido (sin contoneo lateral artificial).
      const sideLean =
        pose.row === 'side'
          ? (pose.flipX ? 1 : -1) * (state.isSprinting ? 0.055 : 0.022)
          : 0;
      const tiltSettle = Math.min(1, dtSec * 16);

      offsetY = bounce;
      scaleXFactor = 1 - squash * 0.4;
      scaleYFactor = 1 + squash;
      shadowScale = 1 - bounce * 1.15;
      this.spriteMesh.rotation.z += (sideLean - this.spriteMesh.rotation.z) * tiltSettle;
    } else if (activeEmote === 'sleep') {
      // Dormitando suavemente: respiración lenta y cabeceo relajado
      const slowBreath = Math.sin(emoteT * 1.6);
      const nod = Math.sin(emoteT * 1.15) * 0.042;
      scaleXFactor = 1.03 - slowBreath * 0.016;
      scaleYFactor = 0.94 + slowBreath * 0.024;
      this.spriteMesh.rotation.z += (nod - this.spriteMesh.rotation.z) * Math.min(1, dtSec * 8);
    } else if (activeEmote === 'whistle') {
      // Silbando una melodía: vaivén rítmico alegre y ligero rebote
      const beat = Math.abs(Math.sin(emoteT * 4.0));
      const sway = Math.sin(emoteT * 2.0) * 0.036;
      offsetY = beat * 0.038;
      scaleXFactor = 1 - beat * 0.014;
      scaleYFactor = 1 + beat * 0.022;
      shadowScale = 1 - beat * 0.04;
      this.spriteMesh.rotation.z += (sway - this.spriteMesh.rotation.z) * Math.min(1, dtSec * 12);
    } else if (activeEmote === 'play') {
      // Distraído jugando consigo mismo: saltitos cortos alegres y balanceo juguetón
      const wave = Math.sin(emoteT * 5.0);
      const miniHop = wave > 0 ? wave * wave * 0.14 : 0;
      const tilt = Math.sin(emoteT * 2.5) * 0.05;
      offsetY = miniHop;
      scaleXFactor = 1 - miniHop * 0.2;
      scaleYFactor = 1 + miniHop * 0.3;
      shadowScale = 1 - miniHop * 0.45;
      this.spriteMesh.rotation.z += (tilt - this.spriteMesh.rotation.z) * Math.min(1, dtSec * 14);
    } else {
      const breathe = Math.sin(this.idleTime * 2.6);
      const settle = Math.min(1, dtSec * 14);
      scaleXFactor = 1 - breathe * 0.008;
      scaleYFactor = 1 + breathe * 0.014;
      this.spriteMesh.rotation.z *= 1 - settle;
    }

    if (landingSquash > 0 && !isJumping) {
      // Compresión elástica suave al tocar tierra tras el salto
      scaleXFactor *= 1 + landingSquash * 0.12;
      scaleYFactor *= 1 - landingSquash * 0.13;
      shadowScale *= 1 + landingSquash * 0.12;
    }

    this.spriteMesh.position.y = this.groundOffsetY + offsetY;
    this.spriteMesh.scale.set(
      signX * this.baseWidth * scaleXFactor,
      this.baseHeight * scaleYFactor,
      1
    );
    this.shadowMesh.scale.setScalar(shadowScale);
    this.shadowMaterial.opacity = shadowOpacity;
    this.nameplate.setOffsetY(offsetY);
    this.nameplate.update(dtSec);
    this.emoteVisuals.update(dtSec, activeEmote, offsetY);
  }

  public dispose(): void {
    this.disposed = true;
    this.emoteVisuals.dispose();
    this.nameplate.dispose();
    this.shadowTexture.dispose();
    if (this.spriteTexture) {
      this.spriteTexture.dispose();
      this.spriteTexture = null;
    }
    if (this.expressionTexture) {
      this.expressionTexture.dispose();
      this.expressionTexture = null;
    }
    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.length = 0;
  }

  private applyDirectionalPose(
    state: PlayerState,
    activeEmote: IdleEmoteKind
  ): { row: string; flipX: boolean } {
    const pose = computeDirectionalSpritePose(
      state.facingRad,
      this.currentCameraYaw,
      state.isMoving,
      state.walkCycle,
      this.lastFacing
    );
    this.lastFacing = { row: pose.row, flipX: pose.flipX };

    const canShowExpression =
      activeEmote !== 'none' &&
      !state.isMoving &&
      this.expressionTexture !== null &&
      (pose.row === 'front' || pose.row === 'side');

    if (canShowExpression && this.expressionTexture) {
      const exprCol = EXPRESSION_COL_INDEX[activeEmote];
      const exprRow = pose.row === 'front' ? 0 : 1;
      if (!this.usingExpressionMap) {
        this.syncActiveSpriteTexture(this.expressionTexture);
        this.usingExpressionMap = true;
        this.lastExpressionCol = -1;
        this.lastExpressionRow = -1;
      }
      if (exprCol !== this.lastExpressionCol || exprRow !== this.lastExpressionRow) {
        this.expressionTexture.offset.set(exprCol / 3, (1 - exprRow) / 2);
        this.lastExpressionCol = exprCol;
        this.lastExpressionRow = exprRow;
      }
    } else {
      if (this.usingExpressionMap && this.spriteTexture) {
        this.syncActiveSpriteTexture(this.spriteTexture);
        this.usingExpressionMap = false;
        this.lastAppliedRow = -1;
        this.lastAppliedCol = -1;
      }

      if (
        this.spriteTexture &&
        (pose.rowIndex !== this.lastAppliedRow || pose.colIndex !== this.lastAppliedCol)
      ) {
        this.spriteTexture.offset.set(
          pose.colIndex / SHEET_COLS,
          (SHEET_ROWS - 1 - pose.rowIndex) / SHEET_ROWS
        );
        this.lastAppliedRow = pose.rowIndex;
        this.lastAppliedCol = pose.colIndex;
      }
    }

    const signX = pose.flipX ? -1 : 1;
    if (Math.sign(this.spriteMesh.scale.x) !== signX) {
      this.spriteMesh.scale.x = signX * Math.abs(this.spriteMesh.scale.x);
    }

    return pose;
  }

  private syncActiveSpriteTexture(texture: THREE.Texture): void {
    this.spriteMaterial.map = texture;
    this.spriteMaterial.emissiveMap = texture;
    this.spriteMaterial.needsUpdate = true;
    this.spriteDepthMaterial.map = texture;
    this.spriteDepthMaterial.needsUpdate = true;
    this.spriteDistanceMaterial.map = texture;
    this.spriteDistanceMaterial.needsUpdate = true;
  }

  private createSoftContactShadowTexture(): THREE.CanvasTexture {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        4,
        size / 2,
        size / 2,
        size / 2
      );
      grad.addColorStop(0, 'rgba(27, 17, 20, 0.95)');
      grad.addColorStop(0.55, 'rgba(27, 17, 20, 0.48)');
      grad.addColorStop(1, 'rgba(27, 17, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
}
