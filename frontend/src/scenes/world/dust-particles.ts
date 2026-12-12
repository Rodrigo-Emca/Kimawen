import * as THREE from 'three';

interface DustParticle {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  lifetime: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

const POOL_SIZE = 28;

/**
 * Pequeño sistema de partículas cálidas de polvo (pool fijo sin asignaciones por frame)
 * para acompañar el salto corto (`Space`) y la carrera (`Shift`) en el valle HD-2D.
 */
export class WorldDustParticles {
  public readonly group = new THREE.Group();

  private readonly sharedGeometry: THREE.CircleGeometry;
  private readonly particles: DustParticle[] = [];

  constructor() {
    this.sharedGeometry = new THREE.CircleGeometry(0.11, 10);

    for (let i = 0; i < POOL_SIZE; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf2dfc0 : 0xdcc39b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sharedGeometry, material);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);

      this.particles.push({
        mesh,
        material,
        active: false,
        age: 0,
        lifetime: 0.35,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.5,
        endScale: 1.3,
        baseOpacity: 0.55,
      });
    }
  }

  public emitTakeoffPuff(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.07, z, 3, 0.42, 0.32, 0.42, 0.45);
  }

  public emitLandingPuff(x: number, y: number, z: number): void {
    this.spawnRing(x, y + 0.06, z, 5, 0.72, 0.38, 0.55, 0.58);
  }

  public emitSprintStep(x: number, y: number, z: number, facingRad: number): void {
    const backX = -Math.sin(facingRad);
    const backZ = -Math.cos(facingRad);
    const jitter = (Math.random() - 0.5) * 0.24;
    const perpX = -backZ * jitter;
    const perpZ = backX * jitter;

    this.spawnOne(
      x + backX * 0.22 + perpX,
      y + 0.06,
      z + backZ * 0.22 + perpZ,
      backX * 0.36 + (Math.random() - 0.5) * 0.25,
      0.34 + Math.random() * 0.16,
      backZ * 0.36 + (Math.random() - 0.5) * 0.25,
      0.32 + Math.random() * 0.12,
      0.46,
      1.15,
      0.48
    );
  }

  public update(dtSec: number, cameraYawRad: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dtSec;
      if (p.age >= p.lifetime) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      const t = p.age / p.lifetime;
      const easeOut = 1 - (1 - t) * (1 - t);

      p.mesh.position.x += p.vx * dtSec;
      p.mesh.position.y += p.vy * dtSec;
      p.mesh.position.z += p.vz * dtSec;
      p.vx *= Math.max(0, 1 - dtSec * 3.4);
      p.vz *= Math.max(0, 1 - dtSec * 3.4);
      p.vy *= Math.max(0, 1 - dtSec * 2.2);

      const scale = p.startScale + (p.endScale - p.startScale) * easeOut;
      p.mesh.scale.setScalar(scale);
      p.mesh.rotation.y = cameraYawRad;
      p.material.opacity = p.baseOpacity * (1 - t);
    }
  }

  public dispose(): void {
    this.sharedGeometry.dispose();
    for (const p of this.particles) {
      p.material.dispose();
    }
    this.particles.length = 0;
  }

  private spawnRing(
    x: number,
    y: number,
    z: number,
    count: number,
    radialSpeed: number,
    lifetime: number,
    startScale: number,
    opacity: number
  ): void {
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i += 1) {
      const angle = baseAngle + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = radialSpeed * (0.75 + Math.random() * 0.45);
      this.spawnOne(
        x + Math.cos(angle) * 0.14,
        y,
        z + Math.sin(angle) * 0.14,
        Math.cos(angle) * speed,
        0.26 + Math.random() * 0.22,
        Math.sin(angle) * speed,
        lifetime * (0.85 + Math.random() * 0.3),
        startScale,
        startScale * 2.25,
        opacity
      );
    }
  }

  private spawnOne(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    lifetime: number,
    startScale: number,
    endScale: number,
    baseOpacity: number
  ): void {
    const slot = this.particles.find((item) => !item.active) ?? this.particles[0];
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.baseOpacity = baseOpacity;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(startScale);
    slot.material.opacity = baseOpacity;
    slot.mesh.visible = true;
  }
}
