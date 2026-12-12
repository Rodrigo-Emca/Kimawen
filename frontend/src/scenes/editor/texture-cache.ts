import * as THREE from 'three';

const SEAMLESS_SIZE = 256;

/**
 * Dibuja una imagen cuadrada de terreno en modo 100% repetible sin costuras sobre `targetCanvas`
 * (256×256 fijos para compatibilidad total con `texSubImage2D` en WebGL2).
 */
function paintSeamlessIntoCanvas(image: HTMLImageElement, targetCanvas: HTMLCanvasElement): void {
  const size = targetCanvas.width;
  const half = Math.floor(size / 2);
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  // 1. Base desplazada (half, half): sus 4 bordes exteriores salen del centro limpio de la imagen
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(image, -half, -half, size, size);
  ctx.drawImage(image, size - half, -half, size, size);
  ctx.drawImage(image, -half, size - half, size, size);
  ctx.drawImage(image, size - half, size - half, size, size);

  // 2. Capa central con máscara suave hacia los bordes para borrar la cruz interna
  const overlay = document.createElement('canvas');
  overlay.width = size;
  overlay.height = size;
  const octx = overlay.getContext('2d');
  if (!octx) return;

  octx.drawImage(image, 0, 0, size, size);
  const imgData = octx.getImageData(0, 0, size, size);
  const data = imgData.data;

  for (let y = 0; y < size; y += 1) {
    const ny = Math.abs((y + 0.5) / size - 0.5) * 2;
    const wy = Math.cos((ny * Math.PI) / 2);
    for (let x = 0; x < size; x += 1) {
      const nx = Math.abs((x + 0.5) / size - 0.5) * 2;
      const wx = Math.cos((nx * Math.PI) / 2);
      const weight = Math.pow(Math.max(0, wx * wy), 1.35);
      const alphaIdx = (y * size + x) * 4 + 3;
      data[alphaIdx] = Math.round(data[alphaIdx] * weight);
    }
  }
  octx.putImageData(imgData, 0, 0);

  ctx.drawImage(overlay, 0, 0);
}

/**
 * Caché de texturas Three.js configuradas para preservar la nitidez Soft Pixel Art / HD-2D.
 * Soporta tanto sprites normales como texturas de terreno continuas sin costuras (`seamless`).
 */
export class EditorTextureCache {
  private readonly loader = new THREE.TextureLoader();
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly seamlessTerrains = new Map<string, THREE.CanvasTexture>();
  private readonly maxAnisotropy: number;

  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  }

  public getTexture(url: string, onLoad?: (texture: THREE.Texture) => void): THREE.Texture {
    const existing = this.textures.get(url);
    if (existing) {
      if (onLoad && existing.image) {
        onLoad(existing);
      }
      return existing;
    }

    const texture = this.loader.load(url, (loaded) => {
      loaded.needsUpdate = true;
      onLoad?.(loaded);
    });

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = this.maxAnisotropy;

    this.textures.set(url, texture);
    return texture;
  }

  /**
   * Devuelve una textura de terreno de 256×256 con repetición infinita sin costuras,
   * pre-rellenada con `fallbackColor` mientras termina de cargar el PNG.
   */
  public getSeamlessTerrainTexture(url: string, fallbackColor = '#7c964c'): THREE.Texture {
    const existing = this.seamlessTerrains.get(url);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = SEAMLESS_SIZE;
    canvas.height = SEAMLESS_SIZE;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = fallbackColor;
      ctx.fillRect(0, 0, SEAMLESS_SIZE, SEAMLESS_SIZE);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.anisotropy = this.maxAnisotropy;
    texture.needsUpdate = true;

    this.seamlessTerrains.set(url, texture);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!this.seamlessTerrains.has(url)) return;
      paintSeamlessIntoCanvas(img, canvas);
      texture.needsUpdate = true;
    };
    img.src = url;

    return texture;
  }

  public dispose(): void {
    for (const texture of this.textures.values()) {
      texture.dispose();
    }
    this.textures.clear();

    for (const texture of this.seamlessTerrains.values()) {
      texture.dispose();
    }
    this.seamlessTerrains.clear();
  }
}
