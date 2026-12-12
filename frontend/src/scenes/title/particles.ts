import { SCENE_HEIGHT, SCENE_WIDTH } from './constants';

export interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  radius: number;
}

export interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
  alpha: number;
  puffs: ReadonlyArray<{ dx: number; dy: number; rx: number; ry: number }>;
}

export interface SmokePuff {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  drift: number;
  wobblePhase: number;
}

export interface Star {
  x: number;
  y: number;
  phase: number;
  size: number;
}

export interface Bird {
  x: number;
  y: number;
  speed: number;
  wingPhase: number;
  scale: number;
}

export interface GrassBlade {
  x: number;
  baseY: number;
  height: number;
  lean: number;
  phase: number;
  color: string;
  flowerColor?: string;
}

export function createFireflies(count: number, seed = 42): Firefly[] {
  let state = seed >>> 0;
  const nextRand = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  const flies: Firefly[] = [];
  for (let i = 0; i < count; i += 1) {
    flies.push({
      x: nextRand() * SCENE_WIDTH,
      y: 124 + nextRand() * (SCENE_HEIGHT - 138),
      vx: (nextRand() - 0.5) * 9,
      vy: (nextRand() - 0.5) * 4.5,
      phase: nextRand() * Math.PI * 2,
      radius: nextRand() > 0.65 ? 2 : 1,
    });
  }
  return flies;
}

export function createClouds(): Cloud[] {
  return [
    {
      x: 36,
      y: 52,
      scale: 1,
      speed: 2.6,
      alpha: 1,
      puffs: [
        { dx: 0, dy: 4, rx: 22, ry: 7 },
        { dx: 18, dy: -2, rx: 18, ry: 10 },
        { dx: 38, dy: 1, rx: 24, ry: 9 },
        { dx: 60, dy: 5, rx: 16, ry: 6 },
      ],
    },
    {
      x: 168,
      y: 34,
      scale: 1.15,
      speed: 1.9,
      alpha: 1,
      puffs: [
        { dx: 0, dy: 5, rx: 26, ry: 7 },
        { dx: 22, dy: -3, rx: 22, ry: 11 },
        { dx: 46, dy: 0, rx: 26, ry: 10 },
        { dx: 70, dy: 5, rx: 18, ry: 6 },
      ],
    },
    {
      x: 326,
      y: 44,
      scale: 0.95,
      speed: 2.3,
      alpha: 1,
      puffs: [
        { dx: 0, dy: 4, rx: 20, ry: 6 },
        { dx: 16, dy: -2, rx: 19, ry: 9 },
        { dx: 36, dy: 2, rx: 22, ry: 8 },
        { dx: 54, dy: 5, rx: 14, ry: 5 },
      ],
    },
    {
      x: 422,
      y: 72,
      scale: 0.85,
      speed: 3.1,
      alpha: 1,
      puffs: [
        { dx: 0, dy: 3, rx: 18, ry: 5 },
        { dx: 16, dy: -2, rx: 16, ry: 8 },
        { dx: 32, dy: 2, rx: 18, ry: 6 },
      ],
    },
    {
      x: 104,
      y: 84,
      scale: 0.8,
      speed: 3.4,
      alpha: 1,
      puffs: [
        { dx: 0, dy: 3, rx: 16, ry: 5 },
        { dx: 15, dy: -1, rx: 18, ry: 7 },
        { dx: 32, dy: 3, rx: 14, ry: 5 },
      ],
    },
  ];
}

export function createStars(): Star[] {
  const raw: Array<[number, number, number]> = [
    [28, 12, 1],
    [76, 22, 1],
    [122, 10, 1],
    [186, 18, 1],
    [244, 12, 1],
    [308, 20, 1],
    [372, 11, 1],
    [428, 18, 1],
    [458, 9, 1],
    [54, 34, 1],
    [214, 30, 1],
    [398, 28, 1],
  ];
  return raw.map(([x, y, size], i) => ({ x, y, size, phase: i * 0.9 }));
}

export function createBirds(): Bird[] {
  return [
    { x: 112, y: 74, speed: 8.5, wingPhase: 0.2, scale: 1 },
    { x: 124, y: 79, speed: 8.5, wingPhase: 1.5, scale: 1 },
    { x: 134, y: 72, speed: 8.5, wingPhase: 2.6, scale: 1 },
    { x: 310, y: 66, speed: 7.2, wingPhase: 0.9, scale: 1 },
  ];
}

export function createInitialSmoke(): SmokePuff[] {
  const puffs: SmokePuff[] = [];
  for (let i = 0; i < 4; i += 1) {
    puffs.push({
      x: 376 + i * 4,
      y: 146 - i * 8,
      age: i * 1.1,
      maxAge: 5.8,
      drift: 3.6,
      wobblePhase: i * 1.3,
    });
  }
  return puffs;
}

export function createGrassBlades(): GrassBlade[] {
  const blades: GrassBlade[] = [];
  const palette = ['#263b2b', '#335237', '#456b40', '#5e8247'];
  const flowers = ['#ffe38c', '#fff3d6', '#ec9a86', '#f7be72'];

  let state = 90210;
  const rand = (): number => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  for (let x = 2; x < SCENE_WIDTH; x += 4) {
    const height = 5 + Math.round(rand() * 8);
    const hasFlower = rand() > 0.87;
    blades.push({
      x,
      baseY: SCENE_HEIGHT - Math.round(rand() * 5),
      height,
      lean: Math.round((rand() - 0.5) * 3),
      phase: rand() * Math.PI * 2,
      color: palette[Math.floor(rand() * palette.length)],
      flowerColor: hasFlower ? flowers[Math.floor(rand() * flowers.length)] : undefined,
    });
  }
  return blades;
}
