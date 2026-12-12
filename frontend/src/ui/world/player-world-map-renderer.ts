import type {
  PlayerWorldDiscoveryState,
  WorldAtlasDocument,
  WorldRoute,
} from '../../core/world-atlas';

export interface MapCanvasRenderParams {
  canvas: HTMLCanvasElement;
  viewportWidth: number;
  viewportHeight: number;
  mapWidth: number;
  mapHeight: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  isFullDev: boolean;
  showRevealedRoads: boolean;
  atlas: WorldAtlasDocument;
  discovery: PlayerWorldDiscoveryState;
}

function loadHtmlImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Renderizador 2D acelerado por `<canvas>` del tamaño del viewport visible para el Mapa del Jugador.
 * Reemplaza el antiguo DOM `<svg mask>` de 7668×5460 (41,8 MP) que provocaba re-rasterización en CPU
 * al arrastrar, logrando 60 FPS constantes durante paneo y zoom.
 */
export class PlayerWorldMapCanvasRenderer {
  private baseUrl = '';
  private reliefUrl = '';
  private baseImg: HTMLImageElement | null = null;
  private reliefImg: HTMLImageElement | null = null;
  private darkBaseCanvas: HTMLCanvasElement | null = null;
  private loadPromise: Promise<void> | null = null;

  private revealScratchCanvas: HTMLCanvasElement | null = null;
  private maskScratchCanvas: HTMLCanvasElement | null = null;
  private lastCanvasCssW = 0;
  private lastCanvasCssH = 0;
  private lastDpr = 1;

  public isReady(): boolean {
    return Boolean(this.reliefImg && (this.darkBaseCanvas || this.baseImg));
  }

  public async ensureLoaded(baseUrl: string, reliefUrl: string): Promise<void> {
    if (this.baseUrl === baseUrl && this.reliefUrl === reliefUrl && this.isReady()) {
      return;
    }
    if (this.baseUrl === baseUrl && this.reliefUrl === reliefUrl && this.loadPromise) {
      return this.loadPromise;
    }

    this.baseUrl = baseUrl;
    this.reliefUrl = reliefUrl;
    this.loadPromise = (async () => {
      const [baseImg, reliefImg] = await Promise.all([
        loadHtmlImage(baseUrl),
        loadHtmlImage(reliefUrl),
      ]);
      this.baseImg = baseImg;
      this.reliefImg = reliefImg;
      if (baseImg) {
        this.darkBaseCanvas = this.buildDarkenedBaseCanvas(baseImg);
      }
    })();

    return this.loadPromise;
  }

  /**
   * Pre-hornea una sola vez la silueta oscurecida estilo Genshin sobre un canvas optimizado
   * (<= 3834 px de ancho) para evitar recalcular filtros CSS en cada frame de arrastre.
   */
  private buildDarkenedBaseCanvas(baseImg: HTMLImageElement): HTMLCanvasElement {
    const maxW = 3834;
    const ratio = Math.min(1, maxW / Math.max(1, baseImg.naturalWidth));
    const w = Math.max(1, Math.round(baseImg.naturalWidth * ratio));
    const h = Math.max(1, Math.round(baseImg.naturalHeight * ratio));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    if (!ctx) return off;

    ctx.fillStyle = '#0f1726';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.filter = 'brightness(0.28) contrast(1.22) saturate(0.32)';
    ctx.drawImage(baseImg, 0, 0, w, h);
    ctx.restore();
    return off;
  }

  private ensureViewportCanvases(
    mainCanvas: HTMLCanvasElement,
    vw: number,
    vh: number
  ): { dpr: number; pixelW: number; pixelH: number } {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const safeW = Math.max(1, Math.round(vw));
    const safeH = Math.max(1, Math.round(vh));
    const pixelW = Math.round(safeW * dpr);
    const pixelH = Math.round(safeH * dpr);

    if (
      this.lastCanvasCssW !== safeW ||
      this.lastCanvasCssH !== safeH ||
      this.lastDpr !== dpr ||
      mainCanvas.width !== pixelW ||
      mainCanvas.height !== pixelH
    ) {
      this.lastCanvasCssW = safeW;
      this.lastCanvasCssH = safeH;
      this.lastDpr = dpr;

      mainCanvas.width = pixelW;
      mainCanvas.height = pixelH;

      if (!this.revealScratchCanvas) {
        this.revealScratchCanvas = document.createElement('canvas');
      }
      this.revealScratchCanvas.width = pixelW;
      this.revealScratchCanvas.height = pixelH;

      if (!this.maskScratchCanvas) {
        this.maskScratchCanvas = document.createElement('canvas');
      }
      this.maskScratchCanvas.width = pixelW;
      this.maskScratchCanvas.height = pixelH;
    }

    return { dpr, pixelW, pixelH };
  }

  public render(params: MapCanvasRenderParams): void {
    const {
      canvas,
      viewportWidth: vw,
      viewportHeight: vh,
      mapWidth,
      mapHeight,
      scale,
      offsetX,
      offsetY,
      isFullDev,
      showRevealedRoads,
      atlas,
      discovery,
    } = params;

    if (vw <= 0 || vh <= 0 || scale <= 0) return;

    const { dpr } = this.ensureViewportCanvases(canvas, vw, vh);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#121c2d';
    ctx.fillRect(0, 0, vw, vh);

    if (isFullDev) {
      if (this.reliefImg) {
        this.drawVisibleSlice(ctx, this.reliefImg, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
      }
      if (showRevealedRoads) {
        this.drawRoutes(ctx, atlas, discovery, true, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
      }
      return;
    }

    // 1. Capa base oscurecida (silueta limpia de costas y océanos)
    const darkSource = this.darkBaseCanvas ?? this.baseImg;
    if (darkSource) {
      this.drawVisibleSlice(ctx, darkSource, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
    }

    // 2. Zonas reveladas con relieve colorido + rutas recortadas por la niebla suave
    if (!this.reliefImg || !this.revealScratchCanvas || !this.maskScratchCanvas) return;

    const discoveredSet = new Set(discovery.discoveredSettlementIds);
    const visibleCircles: Array<{ cx: number; cy: number; r: number }> = [];
    for (const s of atlas.settlements) {
      if (!discoveredSet.has(s.id)) continue;
      const baseR = s.kind === 'capital' ? 340 : s.kind === 'ciudad' ? 280 : 230;
      const r = baseR * scale;
      const cx = offsetX + s.x * mapWidth * scale;
      const cy = offsetY + s.y * mapHeight * scale;
      if (cx + r < 0 || cx - r > vw || cy + r < 0 || cy - r > vh) continue;
      visibleCircles.push({ cx, cy, r });
    }

    if (visibleCircles.length === 0) return;

    const rctx = this.revealScratchCanvas.getContext('2d');
    const mctx = this.maskScratchCanvas.getContext('2d');
    if (!rctx || !mctx) return;

    // Dibujar máscara suave acumulada solo con los círculos visibles en viewport
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.clearRect(0, 0, vw, vh);
    for (const c of visibleCircles) {
      const grad = mctx.createRadialGradient(c.cx, c.cy, 0, c.cx, c.cy, c.r);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      mctx.fillStyle = grad;
      mctx.beginPath();
      mctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
      mctx.fill();
    }

    // Dibujar porción visible del mapa a color + caminos y aplicar máscara suave
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rctx.globalCompositeOperation = 'source-over';
    rctx.clearRect(0, 0, vw, vh);
    this.drawVisibleSlice(rctx, this.reliefImg, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
    if (showRevealedRoads) {
      this.drawRoutes(rctx, atlas, discovery, false, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
    }

    rctx.globalCompositeOperation = 'destination-in';
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.drawImage(this.maskScratchCanvas, 0, 0);
    rctx.globalCompositeOperation = 'source-over';

    // Volcar resultado recortado sobre el canvas principal
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.revealScratchCanvas, 0, 0);
  }

  /**
   * Copia únicamente la sub-región visible del mapa origen hacia el canvas del viewport,
   * evitando que la GPU/CPU procese millones de píxeles fuera de pantalla.
   */
  private drawVisibleSlice(
    ctx: CanvasRenderingContext2D,
    source: HTMLImageElement | HTMLCanvasElement,
    mapWidth: number,
    mapHeight: number,
    scale: number,
    offsetX: number,
    offsetY: number,
    vw: number,
    vh: number
  ): void {
    const srcTotalW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const srcTotalH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
    if (srcTotalW <= 0 || srcTotalH <= 0) return;

    const scaledW = mapWidth * scale;
    const scaledH = mapHeight * scale;

    // Rectángulo visible en coordenadas de destino (viewport CSS px)
    const dstX0 = Math.max(0, offsetX);
    const dstY0 = Math.max(0, offsetY);
    const dstX1 = Math.min(vw, offsetX + scaledW);
    const dstY1 = Math.min(vh, offsetY + scaledH);
    const dstW = dstX1 - dstX0;
    const dstH = dstY1 - dstY0;
    if (dstW <= 0 || dstH <= 0) return;

    // Convertir a coordenadas de la textura fuente
    const srcX0 = ((dstX0 - offsetX) / scaledW) * srcTotalW;
    const srcY0 = ((dstY0 - offsetY) / scaledH) * srcTotalH;
    const srcW = (dstW / scaledW) * srcTotalW;
    const srcH = (dstH / scaledH) * srcTotalH;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, srcX0, srcY0, srcW, srcH, dstX0, dstY0, dstW, dstH);
  }

  private drawRoutes(
    ctx: CanvasRenderingContext2D,
    atlas: WorldAtlasDocument,
    discovery: PlayerWorldDiscoveryState,
    isFullDev: boolean,
    mapWidth: number,
    mapHeight: number,
    scale: number,
    offsetX: number,
    offsetY: number,
    vw: number,
    vh: number
  ): void {
    const routes = atlas.routes ?? [];
    if (routes.length === 0) return;

    let allowedSettlements: Set<string> | null = null;
    if (!isFullDev) {
      const unlockedSet = new Set(discovery.unlockedRegionIds);
      allowedSettlements = new Set(
        atlas.settlements.filter((s) => unlockedSet.has(s.regionId)).map((s) => s.id)
      );
    }

    const scaledW = mapWidth * scale;
    const scaledH = mapHeight * scale;
    const pad = 40;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const rt of routes) {
      if (rt.isEnabled === false || rt.points.length < 2) continue;
      if (
        allowedSettlements &&
        !allowedSettlements.has(rt.fromSettlementId ?? '') &&
        !allowedSettlements.has(rt.toSettlementId ?? '') &&
        !(rt.connectedSettlementIds ?? []).some((id) => allowedSettlements!.has(id))
      ) {
        continue;
      }

      if (!this.routeIntersectsViewport(rt, scaledW, scaledH, offsetX, offsetY, vw, vh, pad)) {
        continue;
      }

      if (rt.routeType === 'road_primary') {
        ctx.strokeStyle = 'rgba(120, 66, 26, 0.88)';
        ctx.lineWidth = Math.max(2, 7 * scale);
        ctx.setLineDash([]);
      } else if (rt.routeType === 'sea_route') {
        ctx.strokeStyle = 'rgba(226, 240, 255, 0.65)';
        ctx.lineWidth = Math.max(1.5, 4 * scale);
        ctx.setLineDash([14 * scale, 14 * scale]);
      } else {
        ctx.strokeStyle = 'rgba(136, 84, 42, 0.68)';
        ctx.lineWidth = Math.max(1.5, 4 * scale);
        ctx.setLineDash([12 * scale, 10 * scale]);
      }

      ctx.beginPath();
      const [fx, fy] = rt.points[0];
      ctx.moveTo(offsetX + fx * scaledW, offsetY + fy * scaledH);
      for (let i = 1; i < rt.points.length; i++) {
        const [px, py] = rt.points[i];
        ctx.lineTo(offsetX + px * scaledW, offsetY + py * scaledH);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private routeIntersectsViewport(
    rt: WorldRoute,
    scaledW: number,
    scaledH: number,
    offsetX: number,
    offsetY: number,
    vw: number,
    vh: number,
    pad: number
  ): boolean {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [nx, ny] of rt.points) {
      const sx = offsetX + nx * scaledW;
      const sy = offsetY + ny * scaledH;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    return maxX >= -pad && minX <= vw + pad && maxY >= -pad && minY <= vh + pad;
  }
}
