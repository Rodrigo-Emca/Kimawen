import * as THREE from 'three';
import { ISO_PITCH_RAD } from '../editor/camera-math';

const FORESHORTEN_COMPENSATION = 1 / Math.cos(ISO_PITCH_RAD);
const IDLE_OPACITY = 0.36;
const HOVER_OPACITY = 0.98;
const FADE_SPEED = 11;

/**
 * Etiqueta flotante opcional con el nombre del viajero sobre la cabeza del personaje (`T-028`).
 * Permanece sutil y semitransparente en reposo y se aclara suavemente al pasar el mouse sobre el personaje.
 */
export class PlayerNameplate {
  public readonly mesh: THREE.Mesh;

  private readonly geometry: THREE.PlaneGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private texture: THREE.CanvasTexture | null = null;
  private currentName = '';
  private visibleFlag = true;
  private hovered = false;
  private currentOpacity = IDLE_OPACITY;
  private baseAnchorY: number;

  constructor(anchorY: number) {
    this.baseAnchorY = anchorY;
    // Plano unitario 1×1 para controlar ancho y alto exactos sin aplastamiento vertical
    this.geometry = new THREE.PlaneGeometry(1, 1);
    this.material = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: IDLE_OPACITY,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.set(0, anchorY, 0.03);
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  public setName(rawName: string | null | undefined): void {
    const clean = (rawName ?? '').trim();
    if (clean === this.currentName) {
      this.syncVisibility();
      return;
    }
    this.currentName = clean;

    if (this.texture) {
      this.texture.dispose();
      this.texture = null;
    }

    if (!clean) {
      this.material.map = null;
      this.syncVisibility();
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = '700 32px "Nunito", "Segoe UI", sans-serif';
    let textWidth = 110;
    if (ctx) {
      ctx.font = font;
      textWidth = Math.ceil(ctx.measureText(clean).width);
    }

    const padX = 28;
    const width = Math.max(112, Math.min(460, textWidth + padX * 2));
    const height = 66;
    canvas.width = width;
    canvas.height = height;

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      const radius = 20;

      ctx.beginPath();
      ctx.roundRect(3, 3, width - 6, height - 6, radius);
      ctx.fillStyle = 'rgba(34, 24, 29, 0.78)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(243, 199, 132, 0.65)';
      ctx.stroke();

      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#faf1df';
      ctx.fillText(clean, width / 2, height / 2 + 1, width - 24);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;

    this.texture = texture;
    this.material.map = texture;
    this.material.needsUpdate = true;

    // Compensa el acortamiento vertical de la cámara isométrica para que el texto nunca se vea aplastado
    const visualHeight = 0.34;
    const worldHeight = visualHeight * FORESHORTEN_COMPENSATION;
    const worldWidth = (width / height) * visualHeight;
    this.mesh.scale.set(worldWidth, worldHeight, 1);
    this.syncVisibility();
  }

  public setVisible(visible: boolean): void {
    this.visibleFlag = visible;
    this.syncVisibility();
  }

  public setHovered(hovered: boolean): void {
    this.hovered = hovered;
  }

  public update(dtSec: number): void {
    if (!this.mesh.visible) return;
    const target = this.hovered ? HOVER_OPACITY : IDLE_OPACITY;
    const alpha = Math.min(1, dtSec * FADE_SPEED);
    this.currentOpacity += (target - this.currentOpacity) * alpha;
    this.material.opacity = this.currentOpacity;
  }

  public setOffsetY(extraY: number): void {
    this.mesh.position.y = this.baseAnchorY + extraY;
  }

  public dispose(): void {
    if (this.texture) {
      this.texture.dispose();
      this.texture = null;
    }
    this.geometry.dispose();
    this.material.dispose();
  }

  private syncVisibility(): void {
    this.mesh.visible = this.visibleFlag && this.currentName.length > 0;
  }
}
