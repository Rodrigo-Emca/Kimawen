import { SCENE_HEIGHT, SCENE_WIDTH } from './constants';
import {
  CABIN_CHIMNEY_POS,
  drawFootbridge,
  drawLakesidePier,
  drawValleyCottage,
} from './cottage-layer';
import { drawFireflies, drawForegroundMeadow, drawSmoke } from './foreground-layer';
import { drawMountainsAndMist, drawStreamAndPath, drawValleyHills } from './landscape-layer';
import {
  createBirds,
  createClouds,
  createFireflies,
  createGrassBlades,
  createInitialSmoke,
  createStars,
  type Bird,
  type Cloud,
  type Firefly,
  type GrassBlade,
  type SmokePuff,
  type Star,
} from './particles';
import {
  drawBackPixelForest,
  drawForegroundPixelFrame,
  drawLakePixelFoliage,
  drawMidPixelProps,
} from './pixel-foliage-layer';
import { drawBirds, drawClouds, drawSky, drawStarsAndSun, drawSunbeams } from './sky-layer';

export { createFireflies, SCENE_HEIGHT, SCENE_WIDTH };
export type { Firefly };

/**
 * Escena viva 100 % Pixel Art 16-bit (resolución nativa 480×270) de la pantalla
 * principal de Kimawen: cielo con dithering Bayer rosa-dorado, cordillera alpina,
 * colinas de pinos, cabaña acogedora con chimenea humeante, lago reflectante
 * con muelle, puente arqueado y vegetación animada suavemente por la brisa.
 */
export class KimawenTitleScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fireflies: Firefly[];
  private readonly clouds: Cloud[];
  private readonly stars: Star[];
  private readonly birds: Bird[];
  private readonly grassBlades: GrassBlade[];
  private readonly smoke: SmokePuff[];

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;
  private smokeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = SCENE_WIDTH;
    canvas.height = SCENE_HEIGHT;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto 2D para la escena inicial de Kimawen.');
    }
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;

    this.fireflies = createFireflies(26, 2026);
    this.clouds = createClouds();
    this.stars = createStars();
    this.birds = createBirds();
    this.grassBlades = createGrassBlades();
    this.smoke = createInitialSmoke().map((puff, idx) => ({
      ...puff,
      x: CABIN_CHIMNEY_POS.x + idx * 4,
      y: CABIN_CHIMNEY_POS.y - idx * 7,
    }));
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private readonly loop = (timestamp: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.elapsed += dt;

    for (const cloud of this.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x > SCENE_WIDTH + 90) cloud.x = -110;
    }

    for (const bird of this.birds) {
      bird.x += bird.speed * dt;
      bird.wingPhase += dt * 4.4;
      if (bird.x > SCENE_WIDTH + 24) bird.x = -24;
    }

    for (const fly of this.fireflies) {
      fly.x += (fly.vx + Math.sin(this.elapsed * 0.85 + fly.phase) * 4) * dt;
      fly.y += (fly.vy + Math.cos(this.elapsed * 1.05 + fly.phase) * 2.5) * dt;
      if (fly.x < -6) fly.x = SCENE_WIDTH + 6;
      if (fly.x > SCENE_WIDTH + 6) fly.x = -6;
      if (fly.y < 122) fly.y = 122;
      if (fly.y > SCENE_HEIGHT - 8) fly.y = SCENE_HEIGHT - 8;
    }

    this.smokeTimer += dt;
    if (this.smokeTimer >= 0.72) {
      this.smokeTimer = 0;
      this.smoke.push({
        x: CABIN_CHIMNEY_POS.x,
        y: CABIN_CHIMNEY_POS.y,
        age: 0,
        maxAge: 5.8,
        drift: 3.4 + Math.sin(this.elapsed * 1.2) * 1.2,
        wobblePhase: this.elapsed * 1.8,
      });
    }

    for (let i = this.smoke.length - 1; i >= 0; i -= 1) {
      const puff = this.smoke[i];
      puff.age += dt;
      puff.y -= 7.2 * dt;
      puff.x += (puff.drift + Math.sin(this.elapsed * 1.4 + puff.wobblePhase) * 2) * dt;
      if (puff.age >= puff.maxAge) this.smoke.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);

    drawSky(ctx);
    drawStarsAndSun(ctx, this.stars, this.elapsed, 0);
    drawClouds(ctx, this.clouds, 0);
    drawBirds(ctx, this.birds, 0);
    drawMountainsAndMist(ctx, 0);
    drawValleyHills(ctx, 0);
    drawStreamAndPath(ctx, this.elapsed, 0);
    drawBackPixelForest(ctx, this.elapsed, 0);
    drawSmoke(ctx, this.smoke, 0);
    drawValleyCottage(ctx, this.elapsed, 0);
    drawLakePixelFoliage(ctx, this.elapsed, 0);
    drawLakesidePier(ctx, this.elapsed, 0);
    drawMidPixelProps(ctx, this.elapsed, 0);
    drawFootbridge(ctx, 0);
    drawSunbeams(ctx, this.elapsed, 0);
    drawForegroundPixelFrame(ctx, this.elapsed, 0);
    drawForegroundMeadow(ctx, this.grassBlades, this.elapsed, 0);
    drawFireflies(ctx, this.fireflies, this.elapsed, 0);
  }
}
