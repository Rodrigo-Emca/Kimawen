import * as THREE from 'three';
import type { ActiveIdleEmoteKind, IdleEmoteKind } from '../../core/world';

interface EmoteParticle {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  lifetime: number;
  startX: number;
  startY: number;
  driftX: number;
  riseSpeed: number;
  swayFreq: number;
  swayAmp: number;
  baseScale: number;
}

const SYMBOL_CONFIG: Readonly<
  Record<ActiveIdleEmoteKind, readonly { text: string; color: string; stroke: string }[]>
> = {
  sleep: [
    { text: 'z', color: '#e8dcff', stroke: '#35263a' },
    { text: 'Z', color: '#f7ecff', stroke: '#35263a' },
  ],
  whistle: [
    { text: '♪', color: '#ffd88a', stroke: '#3a241b' },
    { text: '♫', color: '#ffe8ad', stroke: '#3a241b' },
  ],
  play: [
    { text: '✦', color: '#ffe599', stroke: '#3a241b' },
    { text: '✿', color: '#f5b895', stroke: '#3a241b' },
  ],
};

function createSymbolTexture(text: string, color: string, stroke: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.font = '700 42px "Pixelify Sans", "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, 32, 34);
    ctx.fillStyle = color;
    ctx.fillText(text, 32, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Símbolos flotantes acogedores sobre la cabeza del personaje durante los estados de
 * inactividad (`sleep`: Zzz, `whistle`: ♪♫, `play`: ✦✿). Se monta dentro del billboardPivot.
 */
export class PlayerEmoteVisuals {
  public readonly group = new THREE.Group();

  private readonly sharedGeometry: THREE.PlaneGeometry;
  private readonly textureBank = new Map<ActiveIdleEmoteKind, THREE.CanvasTexture[]>();
  private readonly particles: EmoteParticle[] = [];
  private spawnTimer = 0;
  private symbolCursor = 0;
  private lastKind: IdleEmoteKind = 'none';

  constructor(private readonly anchorY: number) {
    this.sharedGeometry = new THREE.PlaneGeometry(0.42, 0.42);

    for (const kind of ['sleep', 'whistle', 'play'] as const) {
      const textures = SYMBOL_CONFIG[kind].map((cfg) =>
        createSymbolTexture(cfg.text, cfg.color, cfg.stroke)
      );
      this.textureBank.set(kind, textures);
    }

    for (let i = 0; i < 4; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sharedGeometry, material);
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.group.add(mesh);

      this.particles.push({
        mesh,
        material,
        active: false,
        age: 0,
        lifetime: 1.6,
        startX: 0,
        startY: anchorY,
        driftX: 0.14,
        riseSpeed: 0.45,
        swayFreq: 3,
        swayAmp: 0.08,
        baseScale: 1,
      });
    }
  }

  public update(dtSec: number, activeEmote: IdleEmoteKind, bodyOffsetY: number): void {
    if (activeEmote !== this.lastKind) {
      this.lastKind = activeEmote;
      this.spawnTimer = 0.05;
      if (activeEmote === 'none') {
        this.clearAll();
        return;
      }
    }

    if (activeEmote !== 'none') {
      this.spawnTimer -= dtSec;
      if (this.spawnTimer <= 0) {
        this.spawnSymbol(activeEmote, bodyOffsetY);
        this.spawnTimer = activeEmote === 'sleep' ? 0.95 : activeEmote === 'whistle' ? 0.72 : 0.78;
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dtSec;
      if (p.age >= p.lifetime) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      const t = p.age / p.lifetime;
      const fadeIn = Math.min(1, t / 0.18);
      const fadeOut = Math.min(1, (1 - t) / 0.32);
      const scale = p.baseScale * (0.72 + t * 0.42);

      p.mesh.position.set(
        p.startX + p.driftX * t + Math.sin(p.age * p.swayFreq) * p.swayAmp,
        p.startY + p.riseSpeed * p.age,
        0.04
      );
      p.mesh.scale.setScalar(scale);
      p.material.opacity = fadeIn * fadeOut * 0.95;
    }
  }

  public clearAll(): void {
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
      p.material.opacity = 0;
    }
  }

  public dispose(): void {
    this.sharedGeometry.dispose();
    for (const p of this.particles) {
      p.material.dispose();
    }
    this.particles.length = 0;
    for (const textures of this.textureBank.values()) {
      for (const tex of textures) tex.dispose();
    }
    this.textureBank.clear();
  }

  private spawnSymbol(kind: ActiveIdleEmoteKind, bodyOffsetY: number): void {
    const slot = this.particles.find((item) => !item.active) ?? this.particles[0];
    const textures = this.textureBank.get(kind);
    if (!slot || !textures || textures.length === 0) return;

    const tex = textures[this.symbolCursor % textures.length];
    this.symbolCursor += 1;

    slot.active = true;
    slot.age = 0;
    slot.material.map = tex;
    slot.material.needsUpdate = true;

    if (kind === 'sleep') {
      slot.lifetime = 1.9;
      slot.startX = 0.24;
      slot.startY = this.anchorY + bodyOffsetY - 0.1;
      slot.driftX = 0.22;
      slot.riseSpeed = 0.34;
      slot.swayFreq = 2.4;
      slot.swayAmp = 0.05;
      slot.baseScale = 0.92;
    } else if (kind === 'whistle') {
      slot.lifetime = 1.65;
      slot.startX = (this.symbolCursor % 2 === 0 ? 1 : -1) * 0.22;
      slot.startY = this.anchorY + bodyOffsetY - 0.05;
      slot.driftX = slot.startX * 0.8;
      slot.riseSpeed = 0.44;
      slot.swayFreq = 4.2;
      slot.swayAmp = 0.09;
      slot.baseScale = 0.95;
    } else {
      slot.lifetime = 1.35;
      slot.startX = (Math.random() - 0.5) * 0.56;
      slot.startY = this.anchorY + bodyOffsetY;
      slot.driftX = slot.startX * 0.45;
      slot.riseSpeed = 0.38;
      slot.swayFreq = 5.0;
      slot.swayAmp = 0.06;
      slot.baseScale = 0.88;
    }

    slot.mesh.position.set(slot.startX, slot.startY, 0.04);
    slot.mesh.visible = true;
  }
}
