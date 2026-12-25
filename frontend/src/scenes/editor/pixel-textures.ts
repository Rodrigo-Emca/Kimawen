import * as THREE from 'three';

type PixelPainter = (ctx: CanvasRenderingContext2D, size: number) => void;

function createPixelCanvasTexture(
  size: number,
  painter: PixelPainter,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    painter(ctx, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.needsUpdate = true;
  return texture;
}

function drawWoodPlanks(
  ctx: CanvasRenderingContext2D,
  size: number,
  tones: [string, string, string],
  seamColor = '#2b1e1b'
): void {
  const plankHeight = size / 4;
  for (let row = 0; row < 4; row += 1) {
    const y = row * plankHeight;
    ctx.fillStyle = tones[row % tones.length];
    ctx.fillRect(0, y, size, plankHeight);

    // Luz cálida en el borde superior del tablón
    ctx.fillStyle = 'rgba(255, 224, 178, 0.14)';
    ctx.fillRect(0, y + 1, size, 1);

    // Vetas suaves pixel art
    ctx.fillStyle = 'rgba(43, 30, 27, 0.18)';
    for (let x = 2; x < size - 2; x += 6) {
      const offset = ((row * 7 + x * 3) % Math.max(2, plankHeight - 3)) + 2;
      ctx.fillRect(x, y + offset, 4, 1);
    }

    // Juntas verticales alternadas entre tablones
    const jointX = row % 2 === 0 ? Math.floor(size * 0.35) : Math.floor(size * 0.72);
    ctx.fillStyle = seamColor;
    ctx.fillRect(jointX, y, 1, plankHeight);
    ctx.fillRect(0, y + plankHeight - 1, size, 1);
  }
}

function drawRoofShingles(ctx: CanvasRenderingContext2D, size: number, mossy: boolean): void {
  const tones = ['#7d4633', '#6b3b2c', '#8c513a', '#5e3428'];
  const rowH = 4;
  const colW = 6;

  ctx.fillStyle = '#4c2b22';
  ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < size / rowH; row += 1) {
    const y = row * rowH;
    const shift = (row % 2) * 3;
    for (let col = -1; col <= size / colW + 1; col += 1) {
      const x = col * colW + shift;
      const hash = Math.abs(row * 17 + col * 31);
      ctx.fillStyle = tones[hash % tones.length];
      ctx.fillRect(x + 1, y, colW - 1, rowH - 1);

      // Brillo cálido en el borde superior de cada teja
      ctx.fillStyle = 'rgba(243, 199, 132, 0.16)';
      ctx.fillRect(x + 1, y, colW - 2, 1);

      // Manchas orgánicas de musgo en techos desgastados
      if (mossy && hash % 7 === 0) {
        ctx.fillStyle = hash % 2 === 0 ? '#69843e' : '#809b4a';
        ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 1);
      }
    }
    ctx.fillStyle = '#2b1e1b';
    ctx.fillRect(0, y + rowH - 1, size, 1);
  }
}

function drawStoneWall(ctx: CanvasRenderingContext2D, size: number, mossy: boolean): void {
  ctx.fillStyle = '#4b433c';
  ctx.fillRect(0, 0, size, size);

  const tones = ['#968e80', '#847c6f', '#a69d8e', '#767065'];
  const rowH = 8;
  for (let row = 0; row < size / rowH; row += 1) {
    const y = row * rowH;
    let x = (row % 2) * -5;
    let idx = 0;
    while (x < size) {
      const w = 9 + ((row * 5 + idx * 7) % 5);
      ctx.fillStyle = tones[(row + idx) % tones.length];
      ctx.fillRect(x + 1, y + 1, w - 1, rowH - 2);

      ctx.fillStyle = 'rgba(255, 240, 210, 0.18)';
      ctx.fillRect(x + 1, y + 1, w - 2, 1);

      if (mossy && (row + idx) % 4 === 1) {
        ctx.fillStyle = '#6c8742';
        ctx.fillRect(x + 2, y + 1, Math.min(4, w - 2), 2);
      }

      x += w;
      idx += 1;
    }
  }
}

function drawCrateFace(ctx: CanvasRenderingContext2D, size: number): void {
  drawWoodPlanks(ctx, size, ['#a97248', '#98633e', '#b47c50']);

  // Marco exterior de refuerzo
  ctx.fillStyle = '#75492e';
  ctx.fillRect(0, 0, size, 4);
  ctx.fillRect(0, size - 4, size, 4);
  ctx.fillRect(0, 0, 4, size);
  ctx.fillRect(size - 4, 0, 4, size);

  // Listón diagonal clásico
  ctx.strokeStyle = '#7d4f32';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(4, 4);
  ctx.lineTo(size - 4, size - 4);
  ctx.stroke();

  // Contorno cálido oscuro #2b1e1b y clavos
  ctx.strokeStyle = '#2b1e1b';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.fillStyle = '#2b1e1b';
  ctx.fillRect(2, 2, 1, 1);
  ctx.fillRect(size - 3, 2, 1, 1);
  ctx.fillRect(2, size - 3, 1, 1);
  ctx.fillRect(size - 3, size - 3, 1, 1);
}

function drawCabinWindow(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.fillStyle = '#4a3125';
  ctx.fillRect(0, 0, size, size);

  // Cristal cálido iluminado
  ctx.fillStyle = '#f3bf6e';
  ctx.fillRect(3, 3, size - 6, size - 6);
  ctx.fillStyle = '#ffe5a3';
  ctx.fillRect(4, 4, size - 10, size - 10);

  // Cruz de madera
  ctx.fillStyle = '#4a3125';
  ctx.fillRect(Math.floor(size / 2) - 1, 2, 2, size - 4);
  ctx.fillRect(2, Math.floor(size / 2) - 1, size - 4, 2);

  // Contorno
  ctx.strokeStyle = '#2b1e1b';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
}

function drawCabinDoor(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.fillStyle = '#3d281f';
  ctx.fillRect(0, 0, size, size);

  const inner = 3;
  const plankW = Math.floor((size - inner * 2) / 3);
  const tones = ['#7c4e33', '#6e432b', '#865638'];
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = tones[i];
    ctx.fillRect(inner + i * plankW, inner, plankW - 1, size - inner * 2);
  }

  // Travesaños horizontales y manija dorada
  ctx.fillStyle = '#4f3223';
  ctx.fillRect(inner, 7, size - inner * 2, 3);
  ctx.fillRect(inner, size - 10, size - inner * 2, 3);

  ctx.fillStyle = '#e8a85a';
  ctx.fillRect(size - 8, Math.floor(size / 2), 3, 3);

  ctx.strokeStyle = '#2b1e1b';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
}

function drawWoodRings(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  ctx.fillStyle = '#5e3c28';
  ctx.fillRect(0, 0, size, size);

  const radii = [14, 12, 9, 6, 3];
  const colors = ['#b98c5d', '#d2a673', '#b38456', '#cfa16d', '#9e7248'];
  for (let i = 0; i < radii.length; i += 1) {
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.arc(c, c, radii[i], 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLeafCluster(
  ctx: CanvasRenderingContext2D,
  size: number,
  tones: [string, string, string, string]
): void {
  ctx.fillStyle = tones[0];
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const hash = (x * 19 + y * 37) % 17;
      const offsetX = (y / 4) % 2 === 0 ? 0 : 2;
      const px = (x + offsetX) % size;

      ctx.fillStyle = hash < 5 ? tones[0] : hash < 11 ? tones[1] : hash < 15 ? tones[2] : tones[3];
      ctx.fillRect(px, y, 4, 3);
      ctx.fillRect((px + 1) % size, (y + 1) % size, 2, 3);

      if (hash === 1 || hash === 9) {
        ctx.fillStyle = 'rgba(43, 30, 27, 0.24)';
        ctx.fillRect(px, (y + 3) % size, 3, 1);
      }
    }
  }
}

function drawEarthBank(ctx: CanvasRenderingContext2D, size: number): void {
  // Borde superior de césped/arena colgando sobre el talud de tierra
  ctx.fillStyle = '#6c4934';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#573a29';
  ctx.fillRect(0, Math.floor(size * 0.55), size, size);

  ctx.fillStyle = '#80593e';
  for (let x = 0; x < size; x += 4) {
    const h = 3 + ((x * 7) % 4);
    ctx.fillRect(x, 0, 4, h);
  }

  ctx.fillStyle = '#2b1e1b';
  ctx.fillRect(0, 0, size, 1);
}

function drawCliffRock(ctx: CanvasRenderingContext2D, size: number): void {
  // Pared de risco estratificada estilo Sea of Stars / mapa-inicial-completo.jpg
  // Base rocosa cálida ocre-piedra con grietas sepia y labio superior de césped/musgo
  ctx.fillStyle = '#7b583f';
  ctx.fillRect(0, 0, size, size);

  const rockTones = ['#9d724e', '#896142', '#735039', '#a97e58', '#684734'];
  // Bloques rocosos irregulares en 3 estratos
  const strata = [
    { y: 6, h: 16 },
    { y: 22, h: 20 },
    { y: 42, h: 22 },
  ];
  for (let s = 0; s < strata.length; s += 1) {
    const row = strata[s];
    let x = (s % 2) * -6;
    let idx = 0;
    while (x < size) {
      const w = 10 + ((s * 11 + idx * 7) % 9);
      ctx.fillStyle = rockTones[(s * 3 + idx) % rockTones.length];
      ctx.fillRect(x + 1, row.y + 1, w - 2, row.h - 2);

      // Luz solar cálida arriba-izquierda en cada faceta de roca
      ctx.fillStyle = 'rgba(246, 212, 152, 0.22)';
      ctx.fillRect(x + 1, row.y + 1, w - 3, 2);

      // Grieta vertical sepia #2b1e1b entre rocas
      ctx.fillStyle = '#3b261d';
      ctx.fillRect(x, row.y, 1, row.h);
      if ((s + idx) % 3 === 0) {
        ctx.fillRect(x + Math.floor(w * 0.5), row.y + 4, 1, row.h - 6);
      }

      // Sombra inferior del estrato
      ctx.fillStyle = 'rgba(43, 30, 27, 0.34)';
      ctx.fillRect(x + 1, row.y + row.h - 2, w - 1, 2);

      x += w;
      idx += 1;
    }
  }

  // Sombra cálida de anclaje al piso inferior
  ctx.fillStyle = 'rgba(43, 30, 27, 0.36)';
  ctx.fillRect(0, size - 5, size, 5);

  // Labio superior de pasto/musgo cayendo en mechones orgánicos sobre el risco
  for (let x = 0; x < size; x += 2) {
    const overhang = 5 + ((x * 13 + 7) % 6);
    ctx.fillStyle = '#4e6c31';
    ctx.fillRect(x, 0, 2, overhang + 1);
    ctx.fillStyle = '#6f8e3f';
    ctx.fillRect(x, 0, 2, Math.max(2, overhang - 2));
    ctx.fillStyle = '#97af54';
    ctx.fillRect(x, 0, 2, 2);
    ctx.fillStyle = '#2b1e1b';
    ctx.fillRect(x, overhang + 1, 2, 1);
  }
}

/**
 * Conjunto compartido de materiales Three.js con texturas Soft Pixel Art
 * calibradas con la paleta cálida "Valle al Atardecer" de Kimawen.
 */
export class PixelMaterialPalette {
  public readonly woodPlanks: THREE.MeshLambertMaterial;
  public readonly woodWarm: THREE.MeshLambertMaterial;
  public readonly woodDark: THREE.MeshLambertMaterial;
  public readonly roofMossy: THREE.MeshLambertMaterial;
  public readonly roofWarm: THREE.MeshLambertMaterial;
  public readonly stoneFoundation: THREE.MeshLambertMaterial;
  public readonly stoneMossy: THREE.MeshLambertMaterial;
  public readonly crate: THREE.MeshLambertMaterial;
  public readonly cabinWindow: THREE.MeshBasicMaterial;
  public readonly cabinDoor: THREE.MeshLambertMaterial;
  public readonly bark: THREE.MeshLambertMaterial;
  public readonly woodRings: THREE.MeshLambertMaterial;
  public readonly mossAccent: THREE.MeshLambertMaterial;
  public readonly ironForged: THREE.MeshLambertMaterial;
  public readonly clothAccent: THREE.MeshLambertMaterial;
  public readonly earthBank: THREE.MeshLambertMaterial;
  public readonly cliffRock: THREE.MeshLambertMaterial;
  public readonly bushLeaf: THREE.MeshLambertMaterial;
  public readonly sproutLeaf: THREE.MeshLambertMaterial;
  public readonly stemGreen: THREE.MeshLambertMaterial;
  public readonly reedHead: THREE.MeshLambertMaterial;
  public readonly flowerCream: THREE.MeshLambertMaterial;
  public readonly flowerGold: THREE.MeshLambertMaterial;
  public readonly flowerPeach: THREE.MeshLambertMaterial;
  public readonly berryRed: THREE.MeshLambertMaterial;

  private readonly textures: THREE.Texture[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    const woodPlanksTex = createPixelCanvasTexture(32, (ctx, s) =>
      drawWoodPlanks(ctx, s, ['#996643', '#8c5c3b', '#a5714c'])
    );
    const woodWarmTex = createPixelCanvasTexture(32, (ctx, s) =>
      drawWoodPlanks(ctx, s, ['#ab744b', '#9d6741', '#b78054'])
    );
    const woodDarkTex = createPixelCanvasTexture(32, (ctx, s) =>
      drawWoodPlanks(ctx, s, ['#613e2a', '#553524', '#6d4731'])
    );
    const roofMossyTex = createPixelCanvasTexture(32, (ctx, s) => drawRoofShingles(ctx, s, true));
    const roofWarmTex = createPixelCanvasTexture(32, (ctx, s) => drawRoofShingles(ctx, s, false));
    const stoneFoundTex = createPixelCanvasTexture(32, (ctx, s) => drawStoneWall(ctx, s, false));
    const stoneMossyTex = createPixelCanvasTexture(32, (ctx, s) => drawStoneWall(ctx, s, true));
    const crateTex = createPixelCanvasTexture(32, drawCrateFace);
    const windowTex = createPixelCanvasTexture(24, drawCabinWindow);
    const doorTex = createPixelCanvasTexture(32, drawCabinDoor);
    const barkTex = createPixelCanvasTexture(32, (ctx, s) =>
      drawWoodPlanks(ctx, s, ['#6e4a33', '#5c3d29', '#7b553b'], '#33221a')
    );
    const ringsTex = createPixelCanvasTexture(32, drawWoodRings);
    const earthBankTex = createPixelCanvasTexture(32, drawEarthBank);
    const cliffRockTex = createPixelCanvasTexture(64, drawCliffRock);
    const bushLeafTex = createPixelCanvasTexture(
      32,
      (ctx, s) => drawLeafCluster(ctx, s, ['#44642a', '#5b7e35', '#789b42', '#9fb855']),
      2,
      2
    );
    const sproutLeafTex = createPixelCanvasTexture(
      32,
      (ctx, s) => drawLeafCluster(ctx, s, ['#5a8235', '#739f41', '#91b84f', '#b8cf68']),
      1,
      1
    );

    this.textures.push(
      woodPlanksTex,
      woodWarmTex,
      woodDarkTex,
      roofMossyTex,
      roofWarmTex,
      stoneFoundTex,
      stoneMossyTex,
      crateTex,
      windowTex,
      doorTex,
      barkTex,
      ringsTex,
      earthBankTex,
      cliffRockTex,
      bushLeafTex,
      sproutLeafTex
    );

    this.woodPlanks = this.track(new THREE.MeshLambertMaterial({ map: woodPlanksTex }));
    this.woodWarm = this.track(new THREE.MeshLambertMaterial({ map: woodWarmTex }));
    this.woodDark = this.track(new THREE.MeshLambertMaterial({ map: woodDarkTex }));
    this.roofMossy = this.track(new THREE.MeshLambertMaterial({ map: roofMossyTex }));
    this.roofWarm = this.track(new THREE.MeshLambertMaterial({ map: roofWarmTex }));
    this.stoneFoundation = this.track(new THREE.MeshLambertMaterial({ map: stoneFoundTex }));
    this.stoneMossy = this.track(new THREE.MeshLambertMaterial({ map: stoneMossyTex }));
    this.crate = this.track(new THREE.MeshLambertMaterial({ map: crateTex }));
    this.cabinWindow = this.track(new THREE.MeshBasicMaterial({ map: windowTex }));
    this.cabinDoor = this.track(new THREE.MeshLambertMaterial({ map: doorTex }));
    this.bark = this.track(new THREE.MeshLambertMaterial({ map: barkTex }));
    this.woodRings = this.track(new THREE.MeshLambertMaterial({ map: ringsTex }));
    this.mossAccent = this.track(new THREE.MeshLambertMaterial({ color: 0x6f8d42 }));
    this.ironForged = this.track(new THREE.MeshLambertMaterial({ color: 0x524a4c }));
    this.clothAccent = this.track(new THREE.MeshLambertMaterial({ color: 0xd96e4c }));
    this.earthBank = this.track(new THREE.MeshLambertMaterial({ map: earthBankTex }));
    this.cliffRock = this.track(new THREE.MeshLambertMaterial({ map: cliffRockTex }));
    this.bushLeaf = this.track(new THREE.MeshLambertMaterial({ map: bushLeafTex }));
    this.sproutLeaf = this.track(new THREE.MeshLambertMaterial({ map: sproutLeafTex }));
    this.stemGreen = this.track(new THREE.MeshLambertMaterial({ color: 0x567738 }));
    this.reedHead = this.track(new THREE.MeshLambertMaterial({ color: 0x6b4028 }));
    this.flowerCream = this.track(new THREE.MeshLambertMaterial({ color: 0xf9ebbd }));
    this.flowerGold = this.track(new THREE.MeshLambertMaterial({ color: 0xf4c864 }));
    this.flowerPeach = this.track(new THREE.MeshLambertMaterial({ color: 0xea8b68 }));
    this.berryRed = this.track(new THREE.MeshLambertMaterial({ color: 0xcf4b42 }));
  }

  public dispose(): void {
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.materials.length = 0;

    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures.length = 0;
  }

  private track<T extends THREE.Material>(material: T): T {
    this.materials.push(material);
    return material;
  }
}
