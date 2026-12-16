import type {
  PlayerWorldDiscoveryState,
  WorldAtlasDocument,
  WorldRoute,
} from '../../core/world-atlas';
import { loadEditableWorldArtAssets, type LoadedArtAssets } from '../../world-editable/art-assets';
import { EditableWorldRenderer } from '../../world-editable/renderer';
import type { EditableWorldDocument } from '../../world-editable/types';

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
  editableDoc?: EditableWorldDocument | null;
  isInteracting?: boolean;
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
 * Renderizador 2D acelerado por `<canvas>` del tamaño del viewport visible para el Mapa del Jugador (`M` / Libro).
 *
 * Usa directamente el Mapamundi Editable (`EditableWorldRenderer` + `editable-world.json`) como
 * fuente única de cartografía (biomas, bosques en 3 densidades, montañas, cuevas, ríos y lagos),
 * manteniendo la silueta oscurecida anti-spoiler y la niebla radial de exploración estilo Genshin Impact.
 * Conserva respaldo automático a capas WebP heredadas únicamente si el documento editable no está disponible.
 */
export class PlayerWorldMapCanvasRenderer {
  private readonly editableRenderer = new EditableWorldRenderer();
  private artAssets: LoadedArtAssets | null = null;
  private editableLoadedKey = '';
  private editableLoadPromise: Promise<void> | null = null;
  private darkSilhouetteCanvas: HTMLCanvasElement | null = null;

  // Fallback heredado WebP (solo si fallase la carga de editable-world.json)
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
    if (this.artAssets?.ready && this.darkSilhouetteCanvas) {
      return true;
    }
    return Boolean(this.reliefImg && (this.darkBaseCanvas || this.baseImg));
  }

  public async ensureEditableLoaded(doc: EditableWorldDocument): Promise<void> {
    const key = `${doc.updatedAt}|${doc.coastlines.length}`;
    if (this.editableLoadedKey === key && this.artAssets?.ready && this.darkSilhouetteCanvas) {
      return;
    }
    if (this.editableLoadedKey === key && this.editableLoadPromise) {
      return this.editableLoadPromise;
    }

    this.editableLoadedKey = key;
    this.editableLoadPromise = (async () => {
      const assets = await loadEditableWorldArtAssets();
      this.artAssets = assets;
      this.editableRenderer.invalidatePaths();
      this.editableRenderer.invalidateTerrain(false);
      this.darkSilhouetteCanvas = this.editableRenderer.renderUnexploredSilhouetteCanvas(doc, assets, 2);
    })();

    return this.editableLoadPromise;
  }

  public async ensureLoaded(baseUrl: string, reliefUrl: string): Promise<void> {
    if (this.baseUrl === baseUrl && this.reliefUrl === reliefUrl && this.reliefImg) {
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
      editableDoc,
      isInteracting = false,
    } = params;

    if (vw <= 0 || vh <= 0 || scale <= 0) return;

    const { dpr } = this.ensureViewportCanvases(canvas, vw, vh);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d1724';
    ctx.fillRect(0, 0, vw, vh);

    const useEditable = Boolean(editableDoc && this.artAssets?.ready && this.darkSilhouetteCanvas);

    if (isFullDev) {
      if (useEditable && editableDoc && this.artAssets) {
        const camera = this.computeWorldCamera(editableDoc, mapWidth, scale, offsetX, offsetY, vw, vh);
        this.editableRenderer.renderPlayerWorldLayer(ctx, vw, vh, dpr, editableDoc, this.artAssets, camera, {
          showBorders: true,
          isInteracting,
        });
      } else if (this.reliefImg) {
        this.drawVisibleSlice(ctx, this.reliefImg, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
      }
      if (showRevealedRoads) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawRoutes(ctx, atlas, discovery, true, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
      }
      return;
    }

    // 1. Capa base oscurecida (silueta limpia de costas y océanos sin spoilers)
    const darkSource = useEditable
      ? this.darkSilhouetteCanvas
      : (this.darkBaseCanvas ?? this.baseImg);
    if (darkSource) {
      this.drawVisibleSlice(
        ctx,
        darkSource,
        mapWidth,
        mapHeight,
        scale,
        offsetX,
        offsetY,
        vw,
        vh,
        isInteracting
      );
    }

    // 2. Zonas reveladas con la cartografía viva + rutas recortadas por la niebla suave
    if (!this.revealScratchCanvas || !this.maskScratchCanvas) return;
    if (!useEditable && !this.reliefImg) return;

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

    // Dibujar porción visible del Mapamundi Editable + caminos revelados y aplicar máscara suave
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rctx.globalCompositeOperation = 'source-over';
    rctx.clearRect(0, 0, vw, vh);

    if (useEditable && editableDoc && this.artAssets) {
      const camera = this.computeWorldCamera(editableDoc, mapWidth, scale, offsetX, offsetY, vw, vh);
      this.editableRenderer.renderPlayerWorldLayer(rctx, vw, vh, dpr, editableDoc, this.artAssets, camera, {
        showBorders: true,
        isInteracting,
      });
    } else if (this.reliefImg) {
      this.drawVisibleSlice(rctx, this.reliefImg, mapWidth, mapHeight, scale, offsetX, offsetY, vw, vh);
    }

    if (showRevealedRoads) {
      rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  private computeWorldCamera(
    doc: EditableWorldDocument,
    mapWidth: number,
    scale: number,
    offsetX: number,
    offsetY: number,
    vw: number,
    vh: number
  ): { cx: number; cy: number; zoom: number } {
    const gw = Math.max(1, doc.world.graphWidth || 1278);
    const worldZoom = (mapWidth / gw) * scale;
    return {
      cx: (vw * 0.5 - offsetX) / worldZoom,
      cy: (vh * 0.5 - offsetY) / worldZoom,
      zoom: worldZoom,
    };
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
    vh: number,
    isInteracting = false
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
    ctx.imageSmoothingQuality = isInteracting ? 'low' : 'high';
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
        ctx.strokeStyle = 'rgba(20, 14, 8, 0.50)';
        ctx.lineWidth = Math.max(2.6, 5.4 * scale);
        ctx.setLineDash([]);
        ctx.beginPath();
        const [fx0, fy0] = rt.points[0];
        ctx.moveTo(offsetX + fx0 * scaledW, offsetY + fy0 * scaledH);
        for (let i = 1; i < rt.points.length; i++) {
          const [px, py] = rt.points[i];
          ctx.lineTo(offsetX + px * scaledW, offsetY + py * scaledH);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(232, 198, 134, 0.92)';
        ctx.lineWidth = Math.max(1.6, 3.6 * scale);
        ctx.setLineDash([]);
      } else if (rt.routeType === 'sea_route') {
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.68)';
        ctx.lineWidth = Math.max(1.3, 2.8 * scale);
        ctx.setLineDash([12 * scale, 10 * scale]);
      } else {
        ctx.strokeStyle = 'rgba(210, 174, 118, 0.78)';
        ctx.lineWidth = Math.max(1.3, 2.8 * scale);
        ctx.setLineDash([9 * scale, 7 * scale]);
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
