import type { LoadedArtAssets } from './art-assets';
import { computePolygonCentroid, fitStampToLand, traceSmoothClosedPath } from './geometry';
import {
  BIOME_BY_ID,
  EVENT_CATEGORY_META,
  getReleaseStatusMeta,
  ROUTE_TYPE_META,
  STAMP_BY_KIND,
  type TerrainTextureFamily,
} from './palette';
import type {
  CoastlinePolygon,
  EditableWorldDocument,
  EditorToolId,
  LayerVisibility,
  StampKind,
  Vec2,
  VisibilityFilters,
  WorldSelection,
} from './types';

export interface CameraState {
  /** World coordinate at center of viewport */
  cx: number;
  cy: number;
  /** Screen pixels per world unit */
  zoom: number;
}

export interface HoverPreviewState {
  worldX: number;
  worldY: number;
  insideCanvas: boolean;
  hoveredCoastId: string | null;
  hoveredNodeIndex: number | null;
  hoveredEdgePoint: Vec2 | null;
  hoveredEdgeCoastId: string | null;
  draftPoints: Vec2[];
  brushRadius: number;
  activeTool: EditorToolId;
  activeStampKind: StampKind;
  stampScale: number;
}

interface ScreenBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface WorldBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function getPolygonBBox(pts: readonly Vec2[]): WorldBBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function boxesOverlap(a: ScreenBox, b: ScreenBox): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

interface ZoomTileMeta {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  zoom: number;
  key: string;
  valid: boolean;
}

const DIRECT_VECTOR_ZOOM_THRESHOLD = 2.15;

export class EditableWorldRenderer {
  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D;
  private zoomTileCanvas: HTMLCanvasElement;
  private zoomTileCtx: CanvasRenderingContext2D;
  private zoomTileMeta: ZoomTileMeta = {
    minX: 0,
    minY: 0,
    maxX: 0,
    maxY: 0,
    zoom: 1,
    key: '',
    valid: false,
  };
  private biomeScratchCanvas: HTMLCanvasElement;
  private biomeScratchCtx: CanvasRenderingContext2D;
  private terrainDirty = true;
  private terrainScale = 2; // 2x (2556x1820) crisp overview cache; high-DPI viewport tile at zoom > 2.15
  private lastTerrainKey = '';

  private regionPathCache = new Map<string, Path2D>();
  private borderPathCache: Path2D[] = [];
  private riverPathCache = new Map<string, Path2D>();
  private cachedPathDocRef: EditableWorldDocument | null = null;

  private coastBBoxCache = new Map<string, WorldBBox>();
  private coastCacheDirty = true;

  private cachedSortedStamps: EditableWorldDocument['stamps'] = [];
  private cachedStampsRef: EditableWorldDocument['stamps'] | null = null;
  private cachedStampsLen = -1;

  private routeBBoxCache = new Map<string, WorldBBox>();
  private cachedRoutesRef: EditableWorldDocument['routes'] | null = null;
  private cachedRoutesLen = -1;

  private bgPatternCache: { img: HTMLImageElement | null; ctx: CanvasRenderingContext2D | null; pat: CanvasPattern | null } = {
    img: null,
    ctx: null,
    pat: null,
  };

  constructor() {
    this.terrainCanvas = document.createElement('canvas');
    const ctx = this.terrainCanvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo crear contexto 2D para el terreno.');
    this.terrainCtx = ctx;

    this.zoomTileCanvas = document.createElement('canvas');
    const zCtx = this.zoomTileCanvas.getContext('2d');
    if (!zCtx) throw new Error('No se pudo crear contexto 2D de tile de zoom.');
    this.zoomTileCtx = zCtx;

    this.biomeScratchCanvas = document.createElement('canvas');
    const bCtx = this.biomeScratchCanvas.getContext('2d');
    if (!bCtx) throw new Error('No se pudo crear contexto 2D auxiliar de biomas.');
    this.biomeScratchCtx = bCtx;
  }

  public invalidateTerrain(lowResForDrag = false): void {
    this.terrainScale = lowResForDrag ? 1 : 2;
    this.terrainDirty = true;
    this.zoomTileMeta.valid = false;
    this.coastCacheDirty = true;
  }

  public invalidatePaths(): void {
    this.cachedPathDocRef = null;
    this.coastCacheDirty = true;
    this.cachedStampsRef = null;
    this.cachedRoutesRef = null;
  }

  private ensureRouteBBoxes(doc: EditableWorldDocument): void {
    if (this.cachedRoutesRef === doc.routes && this.cachedRoutesLen === doc.routes.length) return;
    this.cachedRoutesRef = doc.routes;
    this.cachedRoutesLen = doc.routes.length;
    this.routeBBoxCache.clear();
    for (const rt of doc.routes) {
      if (rt.points.length >= 2) {
        this.routeBBoxCache.set(rt.id, getPolygonBBox(rt.points));
      }
    }
  }

  private ensureCoastCaches(doc: EditableWorldDocument): void {
    if (!this.coastCacheDirty) return;
    this.coastBBoxCache.clear();
    for (const c of doc.coastlines) {
      if (c.points.length < 3) continue;
      this.coastBBoxCache.set(c.id, getPolygonBBox(c.points));
    }
    this.coastCacheDirty = false;
  }

  private getSortedStamps(doc: EditableWorldDocument): EditableWorldDocument['stamps'] {
    if (this.cachedStampsRef === doc.stamps && this.cachedStampsLen === doc.stamps.length) {
      return this.cachedSortedStamps;
    }
    this.cachedStampsRef = doc.stamps;
    this.cachedStampsLen = doc.stamps.length;
    this.cachedSortedStamps = [...doc.stamps].sort((a, b) => a.y - b.y);
    return this.cachedSortedStamps;
  }

  private ensureSvgPathCaches(doc: EditableWorldDocument): void {
    if (this.cachedPathDocRef === doc) return;
    this.cachedPathDocRef = doc;
    this.regionPathCache.clear();
    for (const r of doc.regions) {
      if (r.svgPath) {
        this.regionPathCache.set(r.id, new Path2D(r.svgPath));
      }
    }
    this.borderPathCache = doc.stateBorderPaths.map((d) => new Path2D(d));
    this.riverPathCache.clear();
    for (const rv of doc.rivers) {
      if (rv.svgPath) {
        this.riverPathCache.set(rv.id, new Path2D(rv.svgPath));
      }
    }
  }

  /**
   * Renders physical terrain (ocean, coastal glow, clipped biome painting, parchment grain,
   * inner shore bevel, lakes, rivers) into any Canvas2D context already transformed to world space.
   * When `cullBounds` is provided (deep zoom direct vector mode), skips off-screen elements for 60fps.
   */
  private renderPhysicalTerrainToContext(
    ctx: CanvasRenderingContext2D,
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    layers: LayerVisibility,
    cullBounds: WorldBBox | null,
    effectivePixelScale = 2
  ): void {
    const gw = doc.world.graphWidth;
    const gh = doc.world.graphHeight;

    const minX = cullBounds ? Math.max(0, cullBounds.minX) : 0;
    const minY = cullBounds ? Math.max(0, cullBounds.minY) : 0;
    const maxX = cullBounds ? Math.min(gw, cullBounds.maxX) : gw;
    const maxY = cullBounds ? Math.min(gh, cullBounds.maxY) : gh;

    // 1. Deep midnight ocean base (Image 1 style)
    ctx.fillStyle = '#182e44';
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

    if (assets.oceanTexture) {
      const pattern = ctx.createPattern(assets.oceanTexture, 'repeat');
      if (pattern) {
        ctx.save();
        const texScale = cullBounds ? 0.32 : 0.55;
        ctx.scale(texScale, texScale);
        ctx.fillStyle = pattern;
        ctx.fillRect(minX / texScale, minY / texScale, (maxX - minX) / texScale, (maxY - minY) / texScale);
        ctx.restore();
      }
    }

    // Subtle deep-sea vignette (only full world or clipped)
    const vig = ctx.createRadialGradient(
      gw * 0.52,
      gh * 0.48,
      gh * 0.15,
      gw * 0.5,
      gh * 0.5,
      gw * 0.72
    );
    vig.addColorStop(0, 'rgba(34, 72, 102, 0.14)');
    vig.addColorStop(0.65, 'rgba(15, 31, 48, 0.08)');
    vig.addColorStop(1, 'rgba(7, 15, 25, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

    const glowPad = 42;
    const intersects = (poly: CoastlinePolygon, pad: number): boolean => {
      if (!cullBounds) return true;
      const bb = this.coastBBoxCache.get(poly.id) ?? getPolygonBBox(poly.points);
      return !(
        bb.maxX + pad < cullBounds.minX ||
        bb.minX - pad > cullBounds.maxX ||
        bb.maxY + pad < cullBounds.minY ||
        bb.minY - pad > cullBounds.maxY
      );
    };

    const landPolys = doc.coastlines.filter(
      (c) => c.kind === 'land' && c.points.length >= 3 && intersects(c, glowPad)
    );
    const lakePolys = doc.coastlines.filter(
      (c) => c.kind === 'lake' && c.points.length >= 3 && intersects(c, 12)
    );

    const traceAllLand = () => {
      ctx.beginPath();
      for (const poly of landPolys) {
        traceSmoothClosedPath(ctx, poly.points);
      }
    };

    // 2. Multi-pass coastal glow / shallow water halo (crisp vector at every zoom!)
    if (layers.oceanGlow && landPolys.length > 0) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      traceAllLand();
      ctx.strokeStyle = 'rgba(42, 108, 130, 0.28)';
      ctx.lineWidth = 34;
      ctx.stroke();

      traceAllLand();
      ctx.strokeStyle = 'rgba(76, 166, 184, 0.34)';
      ctx.lineWidth = 17;
      ctx.stroke();

      traceAllLand();
      ctx.strokeStyle = 'rgba(138, 214, 222, 0.48)';
      ctx.lineWidth = 6.5;
      ctx.stroke();

      traceAllLand();
      ctx.strokeStyle = 'rgba(205, 240, 242, 0.45)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Landmass fill + crisp biome-specific textures (grass, sand dunes, forest floor, rock, snow)
    if (landPolys.length > 0) {
      ctx.save();
      traceAllLand();
      ctx.clip();

      const areaW = Math.max(1, maxX - minX);
      const areaH = Math.max(1, maxY - minY);
      const isDeepZoom = cullBounds !== null;

      // Base land texture: lush painted grassland (crisp at all zoom levels!)
      const grassTex = assets.terrainTextures.grass;
      if (grassTex) {
        const grassPat = ctx.createPattern(grassTex, 'repeat');
        if (grassPat) {
          ctx.save();
          const tileScale = isDeepZoom ? 0.085 : 0.16;
          ctx.scale(tileScale, tileScale);
          ctx.fillStyle = grassPat;
          ctx.fillRect(minX / tileScale, minY / tileScale, areaW / tileScale, areaH / tileScale);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = '#8da153';
        ctx.fillRect(minX, minY, areaW, areaH);
      }

      if (layers.biomes) {
        // Group visible biome strokes by texture family for seamless textured blending
        const byFamily: Record<Exclude<TerrainTextureFamily, 'grass'>, typeof doc.biomeStrokes> = {
          sand: [],
          forest: [],
          rock: [],
          snow: [],
        };
        const canopySparseStrokes: typeof doc.biomeStrokes = [];
        const canopyDenseStrokes: typeof doc.biomeStrokes = [];
        const canopyAutumnSparseStrokes: typeof doc.biomeStrokes = [];
        const canopyAutumnDenseStrokes: typeof doc.biomeStrokes = [];
        const nuanceStrokes: typeof doc.biomeStrokes = [];

        for (const stroke of doc.biomeStrokes) {
          const r = Math.max(6, stroke.r * 1.45);
          if (
            cullBounds &&
            (stroke.x + r < cullBounds.minX ||
              stroke.x - r > cullBounds.maxX ||
              stroke.y + r < cullBounds.minY ||
              stroke.y - r > cullBounds.maxY)
          ) {
            continue;
          }
          const meta = BIOME_BY_ID[stroke.biome];
          if (!meta) continue;
          if (meta.family !== 'grass') {
            byFamily[meta.family].push(stroke);
          }
          if (stroke.biome === 'forest' || stroke.biome === 'taiga') {
            canopySparseStrokes.push(stroke);
          } else if (stroke.biome === 'forest-dense' || stroke.biome === 'jungle') {
            canopyDenseStrokes.push(stroke);
          } else if (stroke.biome === 'autumn') {
            canopyAutumnSparseStrokes.push(stroke);
          } else if (stroke.biome === 'autumn-dense') {
            canopyAutumnDenseStrokes.push(stroke);
          }
          if (
            stroke.biome === 'autumn-dense' ||
            stroke.biome === 'wetland' ||
            stroke.biome === 'jungle' ||
            stroke.biome === 'plains' ||
            stroke.biome === 'desert'
          ) {
            nuanceStrokes.push(stroke);
          }
        }

        // Size reusable scratch canvas to visible area at crisp pixel density (capped for 60fps)
        const maxScratchDim = isDeepZoom ? 1024 : 1152;
        const rawScale = Math.min(effectivePixelScale, maxScratchDim / Math.max(areaW, areaH));
        const scratchScale = Math.max(0.5, rawScale);
        const sw = Math.max(2, Math.round(areaW * scratchScale));
        const sh = Math.max(2, Math.round(areaH * scratchScale));
        if (this.biomeScratchCanvas.width !== sw || this.biomeScratchCanvas.height !== sh) {
          this.biomeScratchCanvas.width = sw;
          this.biomeScratchCanvas.height = sh;
        }
        const bCtx = this.biomeScratchCtx;

        const familyOrder: Array<Exclude<TerrainTextureFamily, 'grass'>> = [
          'sand',
          'forest',
          'rock',
          'snow',
        ];
        const tileScales: Record<Exclude<TerrainTextureFamily, 'grass'>, number> = {
          sand: isDeepZoom ? 0.095 : 0.19,
          forest: isDeepZoom ? 0.085 : 0.16,
          rock: isDeepZoom ? 0.085 : 0.16,
          snow: isDeepZoom ? 0.095 : 0.18,
        };

        for (const family of familyOrder) {
          const strokes = byFamily[family];
          if (strokes.length === 0) continue;

          bCtx.save();
          bCtx.setTransform(1, 0, 0, 1, 0, 0);
          bCtx.globalCompositeOperation = 'source-over';
          bCtx.clearRect(0, 0, sw, sh);

          // 1. Paint soft continuous alpha mask for this biome family
          bCtx.setTransform(scratchScale, 0, 0, scratchScale, -minX * scratchScale, -minY * scratchScale);
          for (const stroke of strokes) {
            const r = Math.max(8, stroke.r * 1.48);
            const grad = bCtx.createRadialGradient(stroke.x, stroke.y, r * 0.25, stroke.x, stroke.y, r);
            grad.addColorStop(0, 'rgba(255,255,255,0.92)');
            grad.addColorStop(0.58, 'rgba(255,255,255,0.68)');
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            bCtx.globalAlpha = Math.min(1, (stroke.opacity ?? 0.72) * 1.05);
            bCtx.fillStyle = grad;
            bCtx.beginPath();
            bCtx.arc(stroke.x, stroke.y, r, 0, Math.PI * 2);
            bCtx.fill();
          }

          // 2. Fill mask strictly with crisp high-frequency biome texture (`source-in`)
          bCtx.globalAlpha = 1;
          bCtx.globalCompositeOperation = 'source-in';
          if (family === 'snow') {
            bCtx.fillStyle = '#e8eff6';
            bCtx.fillRect(minX, minY, areaW, areaH);
            const rockTex = assets.terrainTextures.rock;
            if (rockTex) {
              const snowGrain = bCtx.createPattern(rockTex, 'repeat');
              if (snowGrain) {
                bCtx.save();
                bCtx.globalCompositeOperation = 'source-atop';
                bCtx.globalAlpha = 0.14;
                const ts = tileScales.snow;
                bCtx.scale(ts, ts);
                bCtx.fillStyle = snowGrain;
                bCtx.fillRect(minX / ts, minY / ts, areaW / ts, areaH / ts);
                bCtx.restore();
              }
            }
          } else {
            const tex = assets.terrainTextures[family];
            const pat = tex ? bCtx.createPattern(tex, 'repeat') : null;
            if (pat) {
              bCtx.save();
              const ts = tileScales[family];
              bCtx.scale(ts, ts);
              bCtx.fillStyle = pat;
              bCtx.fillRect(minX / ts, minY / ts, areaW / ts, areaH / ts);
              bCtx.restore();
            } else {
              bCtx.fillStyle =
                family === 'sand' ? '#dfc384' : family === 'forest' ? '#3f6435' : '#857d70';
              bCtx.fillRect(minX, minY, areaW, areaH);
            }
          }
          bCtx.restore();

          // 3. Composite crisp textured biome region onto land
          ctx.drawImage(this.biomeScratchCanvas, minX, minY, areaW, areaH);
        }

        // Subtle color-nuance glaze for autumn woods, sunlit plains, bright desert sand, wetland
        if (nuanceStrokes.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          for (const stroke of nuanceStrokes) {
            const meta = BIOME_BY_ID[stroke.biome];
            if (!meta) continue;
            const r = Math.max(8, stroke.r * 1.4);
            const grad = ctx.createRadialGradient(stroke.x, stroke.y, r * 0.2, stroke.x, stroke.y, r);
            grad.addColorStop(0, meta.color);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.globalAlpha = stroke.biome === 'autumn' ? 0.45 : 0.30;
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(stroke.x, stroke.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 4. Painted organic Forest Canopy layers (3 tiers: open meadow -> sparse woodland -> dense forest)
        const paintCanopyLayer = (
          strokes: typeof doc.biomeStrokes,
          canopyImg: HTMLImageElement | null,
          tileScale: number,
          radiusFactor: number,
          layerAlpha: number
        ) => {
          if (strokes.length === 0 || !canopyImg) return;
          bCtx.save();
          bCtx.setTransform(1, 0, 0, 1, 0, 0);
          bCtx.globalCompositeOperation = 'source-over';
          bCtx.clearRect(0, 0, sw, sh);

          bCtx.setTransform(scratchScale, 0, 0, scratchScale, -minX * scratchScale, -minY * scratchScale);
          for (const stroke of strokes) {
            const r = Math.max(7, stroke.r * radiusFactor);
            const grad = bCtx.createRadialGradient(stroke.x, stroke.y, r * 0.25, stroke.x, stroke.y, r);
            grad.addColorStop(0, 'rgba(255,255,255,0.96)');
            grad.addColorStop(0.62, 'rgba(255,255,255,0.70)');
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            bCtx.globalAlpha = Math.min(1, (stroke.opacity ?? 0.72) * 1.08);
            bCtx.fillStyle = grad;
            bCtx.beginPath();
            bCtx.arc(stroke.x, stroke.y, r, 0, Math.PI * 2);
            bCtx.fill();
          }

          bCtx.globalAlpha = 1;
          bCtx.globalCompositeOperation = 'source-in';
          const pat = bCtx.createPattern(canopyImg, 'repeat');
          if (pat) {
            bCtx.save();
            bCtx.scale(tileScale, tileScale);
            bCtx.fillStyle = pat;
            bCtx.fillRect(minX / tileScale, minY / tileScale, areaW / tileScale, areaH / tileScale);
            bCtx.restore();
          }
          bCtx.restore();

          ctx.save();
          ctx.globalAlpha = layerAlpha;
          ctx.drawImage(this.biomeScratchCanvas, minX, minY, areaW, areaH);
          ctx.restore();
        };

        // Lightly wooded / sparse woodlands first (seamless over open grass!)
        paintCanopyLayer(
          canopySparseStrokes,
          assets.canopyTextures.evergreenSparse,
          isDeepZoom ? 0.125 : 0.175,
          1.22,
          0.95
        );
        paintCanopyLayer(
          canopyAutumnSparseStrokes,
          assets.canopyTextures.autumnSparse,
          isDeepZoom ? 0.125 : 0.175,
          1.22,
          0.95
        );
        // Dense thick forests & jungles on top (rich deep foliage!)
        paintCanopyLayer(
          canopyDenseStrokes,
          assets.canopyTextures.evergreenDense,
          isDeepZoom ? 0.095 : 0.145,
          1.12,
          0.92
        );
        paintCanopyLayer(
          canopyAutumnDenseStrokes,
          assets.canopyTextures.autumnDense,
          isDeepZoom ? 0.095 : 0.145,
          1.12,
          0.92
        );
      }

      // Gentle unifying parchment glaze (low alpha so crisp grass/sand/forest/rock textures shine!)
      if (assets.landTexture) {
        const landPattern = ctx.createPattern(assets.landTexture, 'repeat');
        if (landPattern) {
          ctx.save();
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = isDeepZoom ? 0.14 : 0.22;
          const grainScale = isDeepZoom ? 0.14 : 0.35;
          ctx.scale(grainScale, grainScale);
          ctx.fillStyle = landPattern;
          ctx.fillRect(
            minX / grainScale,
            minY / grainScale,
            areaW / grainScale,
            areaH / grainScale
          );
          ctx.restore();
        }
      }

      // Warm coastal inner bevel / dark sepia edge shadow
      traceAllLand();
      ctx.strokeStyle = 'rgba(48, 32, 16, 0.34)';
      ctx.lineWidth = 5.2;
      ctx.stroke();

      traceAllLand();
      ctx.strokeStyle = 'rgba(28, 19, 11, 0.78)';
      ctx.lineWidth = 1.45;
      ctx.stroke();

      ctx.restore();
    }

    // 4. Lake outer shore bank (drawn before rivers so river mouths flow naturally through the bank)
    if (lakePolys.length > 0 && landPolys.length > 0) {
      ctx.save();
      traceAllLand();
      ctx.clip();
      for (const lake of lakePolys) {
        ctx.beginPath();
        traceSmoothClosedPath(ctx, lake.points);
        ctx.strokeStyle = 'rgba(28, 20, 12, 0.62)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Rivers (drawn BEFORE lake interiors so rivers never cut across the middle of lakes!)
    if (layers.rivers) {
      this.ensureSvgPathCaches(doc);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (landPolys.length > 0) {
        ctx.beginPath();
        for (const poly of landPolys) traceSmoothClosedPath(ctx, poly.points);
        for (const lake of lakePolys) traceSmoothClosedPath(ctx, lake.points);
        ctx.clip('evenodd');
      }

      for (const rv of doc.rivers) {
        const cachedPath = rv.svgPath ? this.riverPathCache.get(rv.id) : null;
        if (cachedPath) {
          ctx.fillStyle = '#4f96b3';
          ctx.fill(cachedPath);
          ctx.strokeStyle = 'rgba(25, 58, 74, 0.48)';
          ctx.lineWidth = 0.5;
          ctx.stroke(cachedPath);
        } else if (rv.points.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(rv.points[0][0], rv.points[0][1]);
          for (let i = 1; i < rv.points.length; i++) {
            ctx.lineTo(rv.points[i][0], rv.points[i][1]);
          }
          ctx.strokeStyle = 'rgba(25, 55, 72, 0.55)';
          ctx.lineWidth = rv.width + 1.0;
          ctx.stroke();
          ctx.strokeStyle = '#64b3cf';
          ctx.lineWidth = rv.width;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 6. Lakes water interior drawn cleanly ON TOP of river endpoints (natural confluence, zero overlap!)
    if (lakePolys.length > 0) {
      for (const lake of lakePolys) {
        ctx.save();
        ctx.beginPath();
        traceSmoothClosedPath(ctx, lake.points);
        ctx.clip();

        const bb = getPolygonBBox(lake.points);
        const pad = 4;
        ctx.fillStyle = lake.lakeType === 'salt' ? '#36807b' : '#327292';
        ctx.fillRect(bb.minX - pad, bb.minY - pad, bb.maxX - bb.minX + pad * 2, bb.maxY - bb.minY + pad * 2);

        if (assets.oceanTexture) {
          const lakePat = ctx.createPattern(assets.oceanTexture, 'repeat');
          if (lakePat) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            const ts = cullBounds ? 0.3 : 0.5;
            ctx.scale(ts, ts);
            ctx.fillStyle = lakePat;
            ctx.fillRect(
              (bb.minX - pad) / ts,
              (bb.minY - pad) / ts,
              (bb.maxX - bb.minX + pad * 2) / ts,
              (bb.maxY - bb.minY + pad * 2) / ts
            );
            ctx.restore();
          }
        }

        // Soft inner shallow-water turquoise rim inside the lake shore
        ctx.beginPath();
        traceSmoothClosedPath(ctx, lake.points);
        ctx.strokeStyle = 'rgba(138, 214, 224, 0.45)';
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Subtle crisp edge line
        ctx.beginPath();
        traceSmoothClosedPath(ctx, lake.points);
        ctx.strokeStyle = 'rgba(20, 36, 48, 0.58)';
        ctx.lineWidth = 0.85;
        ctx.stroke();

        ctx.restore();
      }
    }

    // 7. Political Regions Fill (baked into terrain & zoom tile cache — zero per-frame 1,669-bezier clip!)
    if (layers.politicalFill && doc.regions.length > 0 && landPolys.length > 0) {
      this.ensureSvgPathCaches(doc);
      ctx.save();
      traceAllLand();
      ctx.clip();
      ctx.globalAlpha = layers.politicalOpacity;
      for (const reg of doc.regions) {
        const path = this.regionPathCache.get(reg.id);
        if (!path) continue;
        ctx.fillStyle = reg.color || '#66c2a5';
        ctx.fill(path);
      }
      ctx.restore();
    }

    // 8. Regional Dashed Borders (31 KB SVG Path2D baked into terrain & zoom tile cache — 0ms per zoom/pan frame!)
    if (layers.borders && this.borderPathCache.length > 0) {
      this.ensureSvgPathCaches(doc);
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 20, 16, 0.68)';
      ctx.lineWidth = Math.max(0.45, 1.05 / Math.pow(Math.max(1, effectivePixelScale * 0.5), 0.35));
      ctx.setLineDash([3.2, 2.4]);
      for (const bp of this.borderPathCache) {
        ctx.stroke(bp);
      }
      ctx.restore();
    }
  }

  private buildTerrainKey(layers: LayerVisibility, assetsReady: boolean, scale: number): string {
    const polOp = layers.politicalFill ? layers.politicalOpacity.toFixed(2) : '0';
    return `${layers.oceanGlow}|${layers.biomes}|${layers.rivers}|${layers.politicalFill}|${polOp}|${layers.borders}|${assetsReady}|${scale}`;
  }

  private rebuildTerrainCache(
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    layers: LayerVisibility
  ): void {
    const gw = doc.world.graphWidth;
    const gh = doc.world.graphHeight;
    const scale = this.terrainScale;
    const tw = Math.round(gw * scale);
    const th = Math.round(gh * scale);

    if (this.terrainCanvas.width !== tw || this.terrainCanvas.height !== th) {
      this.terrainCanvas.width = tw;
      this.terrainCanvas.height = th;
    }

    const ctx = this.terrainCtx;
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.renderPhysicalTerrainToContext(ctx, doc, assets, layers, null, scale);
    ctx.restore();
    this.terrainDirty = false;
    this.lastTerrainKey = this.buildTerrainKey(layers, assets.ready, scale);
  }

  private rebuildZoomTileCache(
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    layers: LayerVisibility,
    visibleBounds: WorldBBox,
    zoom: number,
    dpr: number,
    terrainKey: string
  ): void {
    const gw = doc.world.graphWidth;
    const gh = doc.world.graphHeight;
    // Add 28% overscan around the viewport so small pans stay instant cache hits
    const visW = visibleBounds.maxX - visibleBounds.minX;
    const visH = visibleBounds.maxY - visibleBounds.minY;
    const padX = visW * 0.28;
    const padY = visH * 0.28;
    const minX = Math.max(0, visibleBounds.minX - padX);
    const minY = Math.max(0, visibleBounds.minY - padY);
    const maxX = Math.min(gw, visibleBounds.maxX + padX);
    const maxY = Math.min(gh, visibleBounds.maxY + padY);
    const areaW = Math.max(1, maxX - minX);
    const areaH = Math.max(1, maxY - minY);

    const maxTileDim = 1500;
    const desiredScale = Math.min(zoom * dpr, maxTileDim / Math.max(areaW, areaH));
    const tileScale = Math.max(2, desiredScale);
    const pw = Math.max(2, Math.round(areaW * tileScale));
    const ph = Math.max(2, Math.round(areaH * tileScale));

    if (this.zoomTileCanvas.width !== pw || this.zoomTileCanvas.height !== ph) {
      this.zoomTileCanvas.width = pw;
      this.zoomTileCanvas.height = ph;
    }

    const ctx = this.zoomTileCtx;
    ctx.save();
    ctx.setTransform(tileScale, 0, 0, tileScale, -minX * tileScale, -minY * tileScale);
    this.renderPhysicalTerrainToContext(
      ctx,
      doc,
      assets,
      layers,
      { minX, minY, maxX, maxY },
      tileScale
    );
    ctx.restore();

    this.zoomTileMeta = {
      minX,
      minY,
      maxX,
      maxY,
      zoom,
      key: terrainKey,
      valid: true,
    };
  }

  public render(
    canvas: HTMLCanvasElement,
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    camera: CameraState,
    layers: LayerVisibility,
    filters: VisibilityFilters,
    selection: WorldSelection,
    hover: HoverPreviewState,
    isInteracting = false
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewW = canvas.clientWidth || canvas.width;
    const viewH = canvas.clientHeight || canvas.height;
    const targetW = Math.max(1, Math.round(viewW * dpr));
    const targetH = Math.max(1, Math.round(viewH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    this.ensureSvgPathCaches(doc);
    this.ensureCoastCaches(doc);
    this.ensureRouteBBoxes(doc);

    const terrainKey = this.buildTerrainKey(layers, assets.ready, this.terrainScale);
    // Always keep base overview terrain cache valid so GPU zoom-in is 100% instantaneous
    if (this.terrainDirty || terrainKey !== this.lastTerrainKey) {
      this.rebuildTerrainCache(doc, assets, layers);
      this.zoomTileMeta.valid = false;
    }

    // Compute visible world rectangle
    const halfW = viewW / (2 * Math.max(0.1, camera.zoom));
    const halfH = viewH / (2 * Math.max(0.1, camera.zoom));
    const visibleBounds: WorldBBox = {
      minX: camera.cx - halfW,
      maxX: camera.cx + halfW,
      minY: camera.cy - halfH,
      maxY: camera.cy + halfH,
    };

    // High-DPI zoom tile cache: during active zoom/pan (`isInteracting`), NEVER block the main thread;
    // render instantaneously from GPU-scaled cache, then sharpen cleanly once interaction settles!
    const wantsHighResTile = camera.zoom > DIRECT_VECTOR_ZOOM_THRESHOLD && this.terrainScale >= 2;
    if (wantsHighResTile && !isInteracting) {
      const m = this.zoomTileMeta;
      const coversView =
        m.valid &&
        m.key === terrainKey &&
        m.minX <= Math.max(0, visibleBounds.minX) + 0.5 &&
        m.maxX >= Math.min(doc.world.graphWidth, visibleBounds.maxX) - 0.5 &&
        m.minY <= Math.max(0, visibleBounds.minY) + 0.5 &&
        m.maxY >= Math.min(doc.world.graphHeight, visibleBounds.maxY) - 0.5 &&
        m.zoom >= camera.zoom * 0.78 &&
        m.zoom <= camera.zoom * 1.35;

      if (!coversView) {
        this.rebuildZoomTileCache(doc, assets, layers, visibleBounds, camera.zoom, dpr, terrainKey);
      }
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Subtle textured deep-ocean backdrop (only needed when viewport extends outside the map!)
    const mapCoversViewport =
      visibleBounds.minX >= 0 &&
      visibleBounds.maxX <= doc.world.graphWidth &&
      visibleBounds.minY >= 0 &&
      visibleBounds.maxY <= doc.world.graphHeight;
    if (!mapCoversViewport) {
      ctx.fillStyle = '#122436';
      ctx.fillRect(0, 0, viewW, viewH);
      if (assets.oceanTexture) {
        if (this.bgPatternCache.img !== assets.oceanTexture || this.bgPatternCache.ctx !== ctx) {
          this.bgPatternCache = {
            img: assets.oceanTexture,
            ctx,
            pat: ctx.createPattern(assets.oceanTexture, 'repeat'),
          };
        }
        if (this.bgPatternCache.pat) {
          ctx.save();
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = this.bgPatternCache.pat;
          ctx.fillRect(0, 0, viewW, viewH);
          ctx.restore();
        }
      }
    }

    // 1. World-space geometry & art layers
    ctx.save();
    ctx.translate(viewW * 0.5, viewH * 0.5);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.cx, -camera.cy);

    this.renderWorldGeometry(
      ctx,
      doc,
      assets,
      camera.zoom,
      layers,
      selection,
      hover,
      visibleBounds,
      wantsHighResTile,
      isInteracting,
      false
    );

    ctx.restore();

    // 2. Crisp Screen-Space Typography, Markers & Collision-Free Labels (Orden 5!)
    this.renderScreenSpaceLabelsAndMarkers(
      ctx,
      doc,
      camera,
      viewW,
      viewH,
      layers,
      filters,
      selection,
      false
    );

    // 3. Compact Screen-Space Scalebar (bottom-right above zoom pill)
    if (layers.frameAndCompass) {
      this.renderScalebar(ctx, viewW, viewH, camera.zoom, doc.world.distanceScaleKmPerPx);
    }

    ctx.restore();
  }

  /**
   * Genera una silueta cartográfica oscurecida y 100% libre de spoilers de costas, islas y lagos
   * para las zonas aún inexploradas del Mapa del Jugador (M / Guía del Viajero).
   */
  public renderUnexploredSilhouetteCanvas(
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    scale = 2
  ): HTMLCanvasElement {
    const gw = doc.world.graphWidth;
    const gh = doc.world.graphHeight;
    const out = document.createElement('canvas');
    out.width = Math.max(2, Math.round(gw * scale));
    out.height = Math.max(2, Math.round(gh * scale));
    const ctx = out.getContext('2d');
    if (!ctx) return out;

    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // 1. Océano nocturno profundo
    ctx.fillStyle = '#0d1724';
    ctx.fillRect(0, 0, gw, gh);

    if (assets.oceanTexture) {
      const pat = ctx.createPattern(assets.oceanTexture, 'repeat');
      if (pat) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.scale(0.55, 0.55);
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, gw / 0.55, gh / 0.55);
        ctx.restore();
      }
    }

    const landPolys = doc.coastlines.filter((c) => c.kind === 'land' && c.points.length >= 3);
    const lakePolys = doc.coastlines.filter((c) => c.kind === 'lake' && c.points.length >= 3);

    const traceAllLand = () => {
      ctx.beginPath();
      for (const poly of landPolys) {
        traceSmoothClosedPath(ctx, poly.points);
      }
    };

    // 2. Halo costero muy sutil en sombras
    if (landPolys.length > 0) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      traceAllLand();
      ctx.strokeStyle = 'rgba(42, 82, 106, 0.22)';
      ctx.lineWidth = 18;
      ctx.stroke();

      traceAllLand();
      ctx.strokeStyle = 'rgba(72, 122, 148, 0.24)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.restore();

      // 3. Masa terrestre inexplorada (pizarra apagada sin biomas ni sellos — cero spoilers)
      ctx.save();
      traceAllLand();
      ctx.clip();
      ctx.fillStyle = '#1b2430';
      ctx.fillRect(0, 0, gw, gh);

      if (assets.landTexture) {
        const landPat = ctx.createPattern(assets.landTexture, 'repeat');
        if (landPat) {
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          ctx.globalAlpha = 0.14;
          ctx.scale(0.35, 0.35);
          ctx.fillStyle = landPat;
          ctx.fillRect(0, 0, gw / 0.35, gh / 0.35);
          ctx.restore();
        }
      }

      traceAllLand();
      ctx.strokeStyle = 'rgba(6, 10, 16, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Lagos interiores oscurecidos
    for (const lake of lakePolys) {
      ctx.save();
      ctx.beginPath();
      traceSmoothClosedPath(ctx, lake.points);
      ctx.fillStyle = '#101d2c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(6, 10, 16, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    return out;
  }

  /**
   * Renderiza la cartografía viva del Mapamundi Editable (terreno, biomas, bosques en 3 densidades,
   * ríos, lagos, montañas/cuevas/sellos y fronteras sutiles) dentro del viewport del Mapa del Jugador,
   * sin textos del editor ni overlays de desarrollo.
   */
  public renderPlayerWorldLayer(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    dpr: number,
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    camera: CameraState,
    options: { showBorders?: boolean; isInteracting?: boolean } = {}
  ): void {
    const isInteracting = Boolean(options.isInteracting);
    const layers: LayerVisibility = {
      oceanGlow: true,
      biomes: true,
      stamps: true,
      rivers: true,
      politicalFill: false,
      politicalOpacity: 0,
      borders: options.showBorders ?? true,
      routes: false, // Las rutas se dibujan en PlayerWorldMapCanvasRenderer respetando reglas anti-spoiler
      routesOpacity: 0,
      blockedZones: false,
      events: false,
      frameAndCompass: false,
    };

    this.ensureSvgPathCaches(doc);
    this.ensureCoastCaches(doc);
    this.ensureRouteBBoxes(doc);

    const terrainKey = this.buildTerrainKey(layers, assets.ready, this.terrainScale);
    if (this.terrainDirty || terrainKey !== this.lastTerrainKey) {
      this.rebuildTerrainCache(doc, assets, layers);
      this.zoomTileMeta.valid = false;
    }

    const halfW = viewW / (2 * Math.max(0.1, camera.zoom));
    const halfH = viewH / (2 * Math.max(0.1, camera.zoom));
    const visibleBounds: WorldBBox = {
      minX: camera.cx - halfW,
      maxX: camera.cx + halfW,
      minY: camera.cy - halfH,
      maxY: camera.cy + halfH,
    };

    const wantsHighResTile = camera.zoom > DIRECT_VECTOR_ZOOM_THRESHOLD && this.terrainScale >= 2;
    if (wantsHighResTile && !isInteracting) {
      const m = this.zoomTileMeta;
      const coversView =
        m.valid &&
        m.key === terrainKey &&
        m.minX <= Math.max(0, visibleBounds.minX) + 0.5 &&
        m.maxX >= Math.min(doc.world.graphWidth, visibleBounds.maxX) - 0.5 &&
        m.minY <= Math.max(0, visibleBounds.minY) + 0.5 &&
        m.maxY >= Math.min(doc.world.graphHeight, visibleBounds.maxY) - 0.5 &&
        m.zoom >= camera.zoom * 0.78 &&
        m.zoom <= camera.zoom * 1.35;

      if (!coversView) {
        this.rebuildZoomTileCache(doc, assets, layers, visibleBounds, camera.zoom, dpr, terrainKey);
      }
    }

    const dummyHover: HoverPreviewState = {
      worldX: 0,
      worldY: 0,
      insideCanvas: false,
      hoveredCoastId: null,
      hoveredNodeIndex: null,
      hoveredEdgePoint: null,
      hoveredEdgeCoastId: null,
      draftPoints: [],
      brushRadius: 20,
      activeTool: 'select',
      activeStampKind: 'mountain-snow',
      stampScale: 1,
    };

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(viewW * 0.5, viewH * 0.5);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.cx, -camera.cy);

    this.renderWorldGeometry(
      ctx,
      doc,
      assets,
      camera.zoom,
      layers,
      { type: 'world' },
      dummyHover,
      visibleBounds,
      wantsHighResTile,
      isInteracting,
      true
    );

    ctx.restore();
  }

  /**
   * Exports a clean, high-resolution PNG snapshot of the entire map (without UI handles).
   */
  public exportHighResPng(
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    layers: LayerVisibility,
    filters: VisibilityFilters,
    exportScale = 2
  ): string {
    const gw = doc.world.graphWidth;
    const gh = doc.world.graphHeight;
    const out = document.createElement('canvas');
    out.width = Math.round(gw * exportScale);
    out.height = Math.round(gh * exportScale);
    const ctx = out.getContext('2d');
    if (!ctx) return '';

    const prevScale = this.terrainScale;
    this.terrainScale = Math.max(2, exportScale);
    this.rebuildTerrainCache(doc, assets, layers);
    this.ensureSvgPathCaches(doc);

    const dummyHover: HoverPreviewState = {
      worldX: 0,
      worldY: 0,
      insideCanvas: false,
      hoveredCoastId: null,
      hoveredNodeIndex: null,
      hoveredEdgePoint: null,
      hoveredEdgeCoastId: null,
      draftPoints: [],
      brushRadius: 20,
      activeTool: 'select',
      activeStampKind: 'mountain-snow',
      stampScale: 1,
    };

    ctx.save();
    ctx.scale(exportScale, exportScale);
    this.ensureCoastCaches(doc);
    this.ensureRouteBBoxes(doc);
    this.renderWorldGeometry(ctx, doc, assets, exportScale, layers, { type: 'world' }, dummyHover, null, false, false, true);
    ctx.restore();

    this.renderScreenSpaceLabelsAndMarkers(
      ctx,
      doc,
      { cx: gw * 0.5, cy: gh * 0.5, zoom: exportScale },
      out.width,
      out.height,
      layers,
      filters,
      { type: 'world' },
      true
    );

    this.terrainScale = prevScale;
    return out.toDataURL('image/png');
  }

  private renderWorldGeometry(
    ctx: CanvasRenderingContext2D,
    doc: EditableWorldDocument,
    assets: LoadedArtAssets,
    zoom: number,
    layers: LayerVisibility,
    selection: WorldSelection,
    hover: HoverPreviewState,
    visibleBounds: WorldBBox | null,
    useHighResTile: boolean,
    isInteracting: boolean,
    isExport: boolean
  ): void {
    const gw = doc.world.graphWidth;
    const gh = doc.world.graphHeight;

    // 1. Physical terrain: fast GPU bilinear during active pan/zoom, crisp high-quality when settled.
    // Skip drawing base overview underneath if zoomTileCanvas already covers the entire viewport!
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = isInteracting ? 'low' : 'high';
    const tileCoversViewport =
      useHighResTile &&
      this.zoomTileMeta.valid &&
      visibleBounds !== null &&
      this.zoomTileMeta.minX <= Math.max(0, visibleBounds.minX) + 0.5 &&
      this.zoomTileMeta.maxX >= Math.min(gw, visibleBounds.maxX) - 0.5 &&
      this.zoomTileMeta.minY <= Math.max(0, visibleBounds.minY) + 0.5 &&
      this.zoomTileMeta.maxY >= Math.min(gh, visibleBounds.maxY) - 0.5;

    if (!tileCoversViewport) {
      ctx.drawImage(this.terrainCanvas, 0, 0, gw, gh);
    }
    if (useHighResTile && this.zoomTileMeta.valid) {
      const m = this.zoomTileMeta;
      ctx.drawImage(this.zoomTileCanvas, m.minX, m.minY, m.maxX - m.minX, m.maxY - m.minY);
    }

    // 2. Selected Political Region Highlight (political fill & 31KB borders are baked in terrain/zoomTile cache!)
    if (!isExport && selection.type === 'region') {
      const selPath = this.regionPathCache.get(selection.id);
      if (selPath) {
        const reg = doc.regions.find((r) => r.id === selection.id);
        ctx.save();
        if (layers.politicalFill && reg) {
          ctx.globalAlpha = Math.min(0.32, layers.politicalOpacity * 0.65 + 0.14);
          ctx.fillStyle = reg.color || '#66c2a5';
          ctx.fill(selPath);
        }
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.2 / Math.max(0.5, zoom);
        ctx.stroke(selPath);
        ctx.restore();
      }
    }

    // 3. Illustrated Physical Relief Stamps (already validated inside land via 9-point full silhouette;
    // NO expensive per-frame 1,669-bezier clip mask at 60fps!)
    if (layers.stamps && doc.stamps.length > 0) {
      const sorted = this.getSortedStamps(doc);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = isInteracting ? 'low' : 'high';
      for (const st of sorted) {
        const meta = STAMP_BY_KIND[st.kind];
        if (!meta) continue;
        const w = meta.baseWidth * st.scale;
        if (
          visibleBounds &&
          (st.x + w < visibleBounds.minX ||
            st.x - w > visibleBounds.maxX ||
            st.y + w < visibleBounds.minY ||
            st.y - w > visibleBounds.maxY)
        ) {
          continue;
        }
        const img = assets.stamps[st.kind];
        const isSel = !isExport && selection.type === 'stamp' && selection.id === st.id;

        if (img && img.naturalWidth > 0) {
          const h = w * (img.naturalHeight / img.naturalWidth);
          const drawX = st.x - w * 0.5;
          const drawY = st.y - h * meta.anchorY;

          if (meta.requiresName) {
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(st.x, st.y + h * 0.04, w * 0.44, h * 0.16, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(14, 20, 12, 0.36)';
            ctx.fill();
            ctx.restore();
          }

          ctx.drawImage(img, drawX, drawY, w, h);

          if (isSel) {
            ctx.save();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.8 / Math.max(0.6, zoom);
            ctx.strokeRect(drawX - 1.5, drawY - 1.5, w + 3, h + 3);
            ctx.restore();
          }
        } else {
          ctx.fillStyle = st.kind.startsWith('mountain') ? '#d6dde5' : '#3e6b3a';
          ctx.beginPath();
          ctx.arc(st.x, st.y, w * 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 4. Roads & Sea Routes (viewport-culled so only visible routes render at deep zoom!)
    if (layers.routes && doc.routes.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const widthScale = 1 / Math.pow(Math.max(1, zoom), 0.42);
      const routePad = 6;
      for (const route of doc.routes) {
        if (route.points.length < 2) continue;
        if (visibleBounds) {
          const bb = this.routeBBoxCache.get(route.id);
          if (
            bb &&
            (bb.maxX + routePad < visibleBounds.minX ||
              bb.minX - routePad > visibleBounds.maxX ||
              bb.maxY + routePad < visibleBounds.minY ||
              bb.minY - routePad > visibleBounds.maxY)
          ) {
            continue;
          }
        }
        const meta = ROUTE_TYPE_META[route.routeType] ?? ROUTE_TYPE_META.road_secondary;
        const isSel = !isExport && selection.type === 'route' && selection.id === route.id;
        ctx.globalAlpha = isSel ? 1 : layers.routesOpacity;
        ctx.beginPath();
        ctx.moveTo(route.points[0][0], route.points[0][1]);
        for (let i = 1; i < route.points.length; i++) {
          ctx.lineTo(route.points[i][0], route.points[i][1]);
        }

        const w = meta.width * widthScale;
        if (route.routeType === 'road_primary' || isSel) {
          ctx.strokeStyle = 'rgba(20, 14, 8, 0.52)';
          ctx.lineWidth = (isSel ? w * 2.1 : w) + 0.9 * widthScale;
          ctx.setLineDash([]);
          ctx.stroke();
        }

        ctx.strokeStyle = isSel ? '#fbbf24' : route.blocked ? '#ef4444' : meta.color;
        ctx.lineWidth = isSel ? w * 1.8 : w;
        const dash = route.blocked ? [4, 3] : meta.dash;
        ctx.setLineDash(dash.map((d) => d * widthScale));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Blocked Zones geometry (labels rendered in screen space)
    if (layers.blockedZones && doc.blockedZones.length > 0) {
      for (const zone of doc.blockedZones) {
        if (zone.points.length < 3) continue;
        const isSel = !isExport && selection.type === 'blocked' && selection.id === zone.id;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(zone.points[0][0], zone.points[0][1]);
        for (let i = 1; i < zone.points.length; i++) {
          ctx.lineTo(zone.points[i][0], zone.points[i][1]);
        }
        ctx.closePath();

        ctx.fillStyle = zone.active ? 'rgba(185, 28, 28, 0.30)' : 'rgba(100, 116, 139, 0.22)';
        ctx.fill();

        ctx.save();
        ctx.clip();
        const bb = getPolygonBBox(zone.points);
        ctx.strokeStyle = zone.active ? 'rgba(248, 113, 113, 0.38)' : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1.1 / Math.max(0.8, zoom * 0.5);
        const step = 10;
        ctx.beginPath();
        for (let d = bb.minX - (bb.maxY - bb.minY); d < bb.maxX + (bb.maxY - bb.minY); d += step) {
          ctx.moveTo(d, bb.minY);
          ctx.lineTo(d + (bb.maxY - bb.minY), bb.maxY);
        }
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = isSel ? '#fbbf24' : zone.active ? '#f87171' : '#94a3b8';
        ctx.lineWidth = (isSel ? 2.4 : 1.5) / Math.max(0.7, zoom);
        ctx.setLineDash([5 / Math.max(0.7, zoom), 3 / Math.max(0.7, zoom)]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Event influence radius circles in world space (pins & labels rendered crisp in screen space)
    if (layers.events && doc.events.length > 0) {
      for (const ev of doc.events) {
        if (ev.radius <= 0) continue;
        const meta = EVENT_CATEGORY_META[ev.category] ?? EVENT_CATEGORY_META.exploracion;
        const isSel = !isExport && selection.type === 'event' && selection.id === ev.id;
        ctx.save();
        ctx.beginPath();
        ctx.arc(ev.wx, ev.wy, ev.radius, 0, Math.PI * 2);
        ctx.fillStyle = ev.active ? `${meta.color}22` : 'rgba(148,163,184,0.10)';
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fbbf24' : ev.active ? `${meta.color}b5` : '#94a3b8';
        ctx.lineWidth = (isSel ? 2 : 1.1) / Math.max(0.7, zoom);
        ctx.setLineDash([4 / Math.max(0.7, zoom), 3 / Math.max(0.7, zoom)]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. In-Map Ornamental Compass Rose + Fantasy Double-Gold Cartographic Frame (skip when fully off-screen!)
    if (layers.frameAndCompass) {
      const nearEdgesOrCompass =
        !visibleBounds ||
        visibleBounds.minX < 140 ||
        visibleBounds.minY < 140 ||
        visibleBounds.maxX > gw - 50 ||
        visibleBounds.maxY > gh - 50;
      if (nearEdgesOrCompass) {
        this.renderInMapCompassAndFrame(ctx, gw, gh, !isInteracting || zoom < 2.2);
      }
    }

    // 8. Interactive Editing Overlays (Coastline Nodes, Draft Polygons, Brush Cursors)
    if (!isExport) {
      this.renderEditingOverlay(ctx, doc, zoom, selection, hover);
    }
  }

  /**
   * Draws an ornate cartographic frame around the map and an 8-point fantasy compass rose
   * integrated directly inside the top-left ocean corner of the world map.
   */
  private renderInMapCompassAndFrame(
    ctx: CanvasRenderingContext2D,
    gw: number,
    gh: number,
    drawRhumbLines = true
  ): void {
    // Subtle rhumb lines radiating from the compass rose across the sea
    const cx = 82;
    const cy = 86;
    ctx.save();
    ctx.beginPath();
    ctx.rect(6, 6, gw - 12, gh - 12);
    ctx.clip();

    if (drawRhumbLines) {
      ctx.strokeStyle = 'rgba(218, 188, 126, 0.08)';
      ctx.lineWidth = 0.7;
      for (let i = 0; i < 16; i++) {
        const ang = (i * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * 1500, cy + Math.sin(ang) * 1500);
        ctx.stroke();
      }
    }

    // Ornate 8-point fantasy compass rose inside the top-left ocean
    ctx.translate(cx, cy);
    const outerR = 38;
    const innerR = 31;

    // Backing disc
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(13, 25, 39, 0.56)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(222, 184, 110, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(222, 184, 110, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Degree ticks
    ctx.strokeStyle = 'rgba(232, 200, 134, 0.48)';
    ctx.lineWidth = 0.75;
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      const r0 = i % 4 === 0 ? innerR - 3 : innerR;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.stroke();
    }

    // Ordinal (diagonal) points
    const drawStarPoint = (ang: number, len: number, width: number, light: string, dark: string) => {
      ctx.save();
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(width, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = light;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(-width, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();
      ctx.restore();
    };

    for (let i = 0; i < 4; i++) {
      drawStarPoint(Math.PI * 0.25 + i * Math.PI * 0.5, 25, 4.8, '#99b0c7', '#445a73');
    }
    // Cardinal points (North emphasized in warm gold)
    drawStarPoint(0, 35, 7.2, '#f7d88b', '#9c6e24');
    drawStarPoint(Math.PI, 32, 6.4, '#dbe5f0', '#5a708a');
    drawStarPoint(Math.PI * 0.5, 32, 6.4, '#dbe5f0', '#5a708a');
    drawStarPoint(-Math.PI * 0.5, 32, 6.4, '#dbe5f0', '#5a708a');

    // Center jewel
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#1d3247';
    ctx.fill();
    ctx.strokeStyle = '#f5d282';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fde68a';
    ctx.fill();

    // Cardinal letters
    ctx.font = '700 10px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('N', 0, -outerR - 8);
    ctx.fillStyle = 'rgba(232, 214, 174, 0.8)';
    ctx.font = '600 8.5px Cinzel, Georgia, serif';
    ctx.fillText('S', 0, outerR + 8);
    ctx.fillText('E', outerR + 8, 0.5);
    ctx.fillText('O', -outerR - 8, 0.5);
    ctx.restore();

    // Ornate Double-Gold Fantasy Border & Corner Filigree around the world map
    ctx.save();
    ctx.strokeStyle = 'rgba(12, 16, 24, 0.92)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, gw - 8, gh - 8);

    ctx.strokeStyle = 'rgba(218, 178, 102, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(4, 4, gw - 8, gh - 8);

    ctx.strokeStyle = 'rgba(218, 178, 102, 0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, gw - 20, gh - 20);

    // Corner filigree accents (inspired by Image 1 & 3)
    const corners: Array<[number, number, number, number]> = [
      [10, 10, 1, 1],
      [gw - 10, 10, -1, 1],
      [10, gh - 10, 1, -1],
      [gw - 10, gh - 10, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(36, 0);
      ctx.lineTo(26, 10);
      ctx.lineTo(10, 10);
      ctx.lineTo(10, 26);
      ctx.lineTo(0, 36);
      ctx.closePath();
      ctx.fillStyle = 'rgba(22, 19, 28, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 188, 112, 0.88)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner gold diamond
      ctx.beginPath();
      ctx.moveTo(10, 4);
      ctx.lineTo(16, 10);
      ctx.lineTo(10, 16);
      ctx.lineTo(4, 10);
      ctx.closePath();
      ctx.fillStyle = '#e8c16b';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Renders all markers & labels in crisp screen-space pixels (Orden 5):
   * - Never scales text giant at high zoom
   * - Clear visual hierarchy: Continentes > Regiones > Capitales > Ciudades > Pueblos > Aldeas > Rutas
   * - Greedy bounding-box collision avoidance guarantees ZERO overlapping names
   */
  private renderScreenSpaceLabelsAndMarkers(
    ctx: CanvasRenderingContext2D,
    doc: EditableWorldDocument,
    camera: CameraState,
    viewW: number,
    viewH: number,
    layers: LayerVisibility,
    filters: VisibilityFilters,
    selection: WorldSelection,
    isExport: boolean
  ): void {
    const zoom = camera.zoom;
    const query = filters.searchQuery.trim().toLowerCase();
    const placedBoxes: ScreenBox[] = [];

    const toScreen = (wx: number, wy: number): [number, number] => [
      (wx - camera.cx) * zoom + viewW * 0.5,
      (wy - camera.cy) * zoom + viewH * 0.5,
    ];

    const onScreen = (sx: number, sy: number, pad = 90): boolean =>
      sx >= -pad && sx <= viewW + pad && sy >= -pad && sy <= viewH + pad;

    const tryReserve = (box: ScreenBox, force = false): boolean => {
      if (!force) {
        for (const existing of placedBoxes) {
          if (boxesOverlap(box, existing)) return false;
        }
      }
      placedBoxes.push(box);
      return true;
    };

    const drawStrokedText = (
      text: string,
      sx: number,
      sy: number,
      font: string,
      fill: string,
      strokeWidth = 3.2,
      baseline: CanvasTextBaseline = 'bottom'
    ) => {
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = baseline;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(10, 13, 20, 0.88)';
      ctx.lineWidth = strokeWidth;
      ctx.strokeText(text, sx, sy);
      ctx.fillStyle = fill;
      ctx.fillText(text, sx, sy);
    };

    const drawScreenPill = (
      text: string,
      sx: number,
      sy: number,
      font: string,
      bg: string,
      fg: string,
      force = false
    ): boolean => {
      ctx.font = font;
      const metrics = ctx.measureText(text);
      const padX = 8;
      const padY = 4;
      const textH = 12;
      const w = metrics.width + padX * 2;
      const h = textH + padY * 2;
      const box: ScreenBox = {
        x1: sx - w * 0.5 - 3,
        y1: sy - h * 0.5 - 2,
        x2: sx + w * 0.5 + 3,
        y2: sy + h * 0.5 + 2,
      };
      if (!tryReserve(box, force)) return false;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(sx - w * 0.5, sy - h * 0.5, w, h, h * 0.48);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(222, 188, 120, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = font;
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, sx, sy + 0.5);
      ctx.restore();
      return true;
    };

    // 1. Blocked zones labels
    if (layers.blockedZones) {
      for (const zone of doc.blockedZones) {
        if (zone.points.length < 3) continue;
        const [cx, cy] = computePolygonCentroid(zone.points);
        const [sx, sy] = toScreen(cx, cy);
        if (!onScreen(sx, sy)) continue;
        drawScreenPill(
          `${zone.active ? '🔒 ' : '🔓 '}${zone.name}`,
          sx,
          sy,
          '600 11px Inter, sans-serif',
          zone.active ? 'rgba(127, 29, 29, 0.9)' : 'rgba(51, 65, 85, 0.85)',
          '#fecaca',
          true
        );
      }
    }

    // 2. Event pins & labels (high priority)
    if (layers.events) {
      for (const ev of doc.events) {
        const [sx, sy] = toScreen(ev.wx, ev.wy);
        if (!onScreen(sx, sy)) continue;
        const meta = EVENT_CATEGORY_META[ev.category] ?? EVENT_CATEGORY_META.exploracion;
        const isSel = !isExport && selection.type === 'event' && selection.id === ev.id;
        const pinR = isSel ? 9 : 7;

        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, pinR, 0, Math.PI * 2);
        ctx.fillStyle = ev.active ? meta.color : '#64748b';
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fef08a' : '#0f172a';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.font = `700 ${pinR * 1.15}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(meta.badge, sx, sy + 0.5);
        ctx.restore();

        if (zoom >= 1.2 || isSel) {
          drawScreenPill(
            ev.name,
            sx,
            sy - pinR - 12,
            '600 10.5px Inter, sans-serif',
            'rgba(24, 18, 36, 0.88)',
            '#fde68a',
            isSel
          );
        }
      }
    }

    // 3. Settlements — cull to viewport FIRST so sorting/drawing only touches on-screen settlements!
    const visibleSettlements = doc.settlements.filter((s) => {
      if (!filters.kinds[s.kind]) return false;
      if (filters.statusFilter !== 'todas' && s.status !== filters.statusFilter) return false;
      const [sx, sy] = toScreen(s.wx, s.wy);
      if (!onScreen(sx, sy, 85)) return false;
      const isMatch = query.length > 0 && s.name.toLowerCase().includes(query);
      const isSel = !isExport && selection.type === 'settlement' && selection.id === s.id;
      if (filters.smartZoomLabels && !isSel && !isMatch) {
        if (s.kind === 'aldea' && zoom < 2.6) return false;
        if (s.kind === 'pueblo' && zoom < 1.6) return false;
        if (s.kind === 'ciudad' && zoom < 1.0) return false;
      }
      return true;
    });

    // Draw markers in screen pixels (clear visual distinction: Capital star/crown > Ciudad double-ring > Pueblo > Aldea)
    for (const s of visibleSettlements) {
      const [sx, sy] = toScreen(s.wx, s.wy);
      if (!onScreen(sx, sy, 40)) continue;
      const isMatch = query.length > 0 && s.name.toLowerCase().includes(query);
      const isSel = !isExport && selection.type === 'settlement' && selection.id === s.id;

      ctx.save();
      if (s.kind === 'capital') {
        const r = isSel || isMatch ? 7.5 : 6;
        // Outer golden ring
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = isSel || isMatch ? '#fde047' : '#f5c556';
        ctx.fill();
        ctx.strokeStyle = '#1a1208';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Inner dark core + gold center dot (distinctive capital emblem)
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.48, 0, Math.PI * 2);
        ctx.fillStyle = '#1c1409';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fef3c7';
        ctx.fill();
      } else if (s.kind === 'ciudad') {
        const r = isSel || isMatch ? 5.6 : 4.6;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = isSel || isMatch ? '#fde047' : '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = '#14110e';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.42, 0, Math.PI * 2);
        ctx.strokeStyle = '#2d2418';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (s.kind === 'pueblo') {
        const r = isSel || isMatch ? 4.4 : 3.3;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle =
          isSel || isMatch
            ? '#fde047'
            : s.status === 'en_desarrollo'
              ? '#fb923c'
              : '#e6ddc8';
        ctx.fill();
        ctx.strokeStyle = '#14110e';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        const r = isSel || isMatch ? 3.5 : 2.3;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = isSel || isMatch ? '#fde047' : '#cfc4ae';
        ctx.fill();
        ctx.strokeStyle = '#14110e';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Helper for placing settlement labels with priority & anti-overlap
    const kindOrder: Record<string, number> = { capital: 0, ciudad: 1, pueblo: 2, aldea: 3 };
    const sortedSettlements = [...visibleSettlements].sort((a, b) => {
      const aSel = !isExport && selection.type === 'settlement' && selection.id === a.id ? -10 : 0;
      const bSel = !isExport && selection.type === 'settlement' && selection.id === b.id ? -10 : 0;
      const aMatch = query && a.name.toLowerCase().includes(query) ? -5 : 0;
      const bMatch = query && b.name.toLowerCase().includes(query) ? -5 : 0;
      return aSel + aMatch + kindOrder[a.kind] - (bSel + bMatch + kindOrder[b.kind]);
    });

    const placeSettlementLabels = (kindsToPlace: Set<string>) => {
      for (const s of sortedSettlements) {
        if (!kindsToPlace.has(s.kind)) continue;
        const [sx, sy] = toScreen(s.wx, s.wy);
        if (!onScreen(sx, sy, 80)) continue;

        const isMatch = query.length > 0 && s.name.toLowerCase().includes(query);
        const isSel = !isExport && selection.type === 'settlement' && selection.id === s.id;
        const showLabel =
          isSel ||
          isMatch ||
          !filters.smartZoomLabels ||
          (s.kind === 'capital' && zoom >= 0.85) ||
          (s.kind === 'ciudad' && zoom >= 1.5) ||
          (s.kind === 'pueblo' && zoom >= 2.2) ||
          (s.kind === 'aldea' && zoom >= 3.2);
        if (!showLabel) continue;

        const font =
          s.kind === 'capital'
            ? '700 13px Cinzel, Georgia, serif'
            : s.kind === 'ciudad'
              ? '700 11.5px Inter, sans-serif'
              : s.kind === 'pueblo'
                ? '500 10.5px Inter, sans-serif'
                : '400 9.5px Inter, sans-serif';
        const fontH = s.kind === 'capital' ? 14 : s.kind === 'ciudad' ? 12 : s.kind === 'pueblo' ? 11 : 10;
        const markerOffset = s.kind === 'capital' ? 10 : s.kind === 'ciudad' ? 8 : 6;

        ctx.font = font;
        const tw = ctx.measureText(s.name).width;
        const ly = sy - markerOffset;
        const box: ScreenBox = {
          x1: sx - tw * 0.5 - 4,
          y1: ly - fontH - 2,
          x2: sx + tw * 0.5 + 4,
          y2: ly + 2,
        };
        if (!tryReserve(box, isSel || isMatch)) continue;

        const statusMeta = getReleaseStatusMeta(s.status);
        const fill =
          isSel || isMatch
            ? '#fde047'
            : s.kind === 'capital'
              ? '#fde68a'
              : s.status !== 'planificada'
                ? statusMeta.color
                : s.kind === 'ciudad'
                  ? '#ffffff'
                  : s.kind === 'pueblo'
                    ? '#e8dec7'
                    : '#cfc4ae';
        drawStrokedText(s.name, sx, ly, font, fill, s.kind === 'capital' ? 3.8 : 2.8, 'bottom');
      }
    };

    // Priority tier A: Capitals & Major Cities
    placeSettlementLabels(new Set(['capital', 'ciudad']));

    // Priority tier B: Continents (dark-gold serif pills on overview zoom)
    if (filters.continents && (!filters.smartZoomLabels || zoom < 2.1)) {
      for (const cont of doc.continents) {
        const [sx, sy] = toScreen(cont.wx, cont.wy);
        if (!onScreen(sx, sy, 120)) continue;
        const isSel = !isExport && selection.type === 'continent' && selection.id === cont.id;
        drawScreenPill(
          cont.name.toUpperCase(),
          sx,
          sy,
          '700 11.5px Cinzel, Georgia, serif',
          isSel ? 'rgba(66, 46, 16, 0.94)' : 'rgba(18, 20, 28, 0.84)',
          isSel ? '#fde047' : '#f3dfb6',
          isSel
        );
      }
    }

    // Priority tier C: Regions (elegant Cinzel serif uppercase, fades gently on extreme zoom)
    if (filters.regions && (!filters.smartZoomLabels || zoom < 6.0)) {
      const regAlpha = zoom > 4.2 ? Math.max(0.25, 1 - (zoom - 4.2) / 2.2) : 0.94;
      for (const reg of doc.regions) {
        if (filters.statusFilter !== 'todas' && reg.status !== filters.statusFilter) continue;
        const isMatch = query.length > 0 && reg.name.toLowerCase().includes(query);
        const isSel = !isExport && selection.type === 'region' && selection.id === reg.id;
        if (filters.smartZoomLabels && zoom < 0.78 && !isSel && !isMatch && reg.status === 'planificada') {
          continue;
        }
        const [sx, sy] = toScreen(reg.wx, reg.wy);
        if (!onScreen(sx, sy, 100)) continue;

        const label = reg.name.toUpperCase();
        const fontSize = Math.round(Math.max(11, Math.min(14, 10.5 + zoom * 0.9)));
        const font = `700 ${fontSize}px Cinzel, Georgia, serif`;
        ctx.font = font;
        const tw = ctx.measureText(label).width;
        const box: ScreenBox = {
          x1: sx - tw * 0.5 - 5,
          y1: sy - fontSize * 0.6 - 3,
          x2: sx + tw * 0.5 + 5,
          y2: sy + fontSize * 0.6 + 3,
        };
        if (!tryReserve(box, isSel || isMatch)) continue;

        ctx.save();
        ctx.globalAlpha = isSel || isMatch ? 1 : regAlpha;
        drawStrokedText(
          label,
          sx,
          sy,
          font,
          isSel || isMatch ? '#fde047' : reg.status === 'en_desarrollo' ? '#fbbf24' : '#f2e0b6',
          3.6,
          'middle'
        );
        ctx.restore();
      }
    }

    // Priority tier D: Towns & Villages (only where they don't collide!)
    placeSettlementLabels(new Set(['pueblo', 'aldea']));

    // Priority tier E: Named Special Forests / Landmarks & Route names
    if (layers.stamps && zoom >= 1.2) {
      for (const st of doc.stamps) {
        if (!st.label) continue;
        const meta = STAMP_BY_KIND[st.kind];
        const isSpecialForest = Boolean(meta?.requiresName);
        if (!isSpecialForest && zoom < 2.2) continue;

        const [sx, sy] = toScreen(st.x, st.y);
        if (!onScreen(sx, sy, 90)) continue;
        const isSel = !isExport && selection.type === 'stamp' && selection.id === st.id;
        const font = isSpecialForest
          ? 'italic 700 11px Cinzel, Georgia, serif'
          : 'italic 600 9.5px Inter, sans-serif';
        ctx.font = font;
        const tw = ctx.measureText(st.label).width;
        const ly = sy + (isSpecialForest ? 16 : 14);
        const box: ScreenBox = {
          x1: sx - tw * 0.5 - 4,
          y1: ly - 12,
          x2: sx + tw * 0.5 + 4,
          y2: ly + 2,
        };
        if (!tryReserve(box, isSel)) continue;

        const color = isSel
          ? '#fde047'
          : st.kind === 'forest-autumn'
            ? '#f8c684'
            : st.kind === 'forest-snow'
              ? '#d4f0ff'
              : isSpecialForest
                ? '#c5efa5'
                : '#e9d8b5';
        drawStrokedText(st.label, sx, ly, font, color, isSpecialForest ? 3.2 : 2.4, 'bottom');
      }
    }

    if (layers.routes && zoom >= 3.2) {
      for (const route of doc.routes) {
        if (route.points.length < 2) continue;
        if (route.routeType === 'road_secondary' && zoom < 5.0) continue;
        const mid = route.points[Math.floor(route.points.length / 2)];
        const [sx, sy] = toScreen(mid[0], mid[1]);
        if (!onScreen(sx, sy, 60)) continue;
        const font = 'italic 500 9px Inter, sans-serif';
        ctx.font = font;
        const tw = ctx.measureText(route.name).width;
        const box: ScreenBox = { x1: sx - tw * 0.5 - 4, y1: sy - 12, x2: sx + tw * 0.5 + 4, y2: sy + 2 };
        if (!tryReserve(box, false)) continue;
        const color = route.routeType === 'sea_route' ? '#9edef0' : '#ebd0a2';
        drawStrokedText(route.name, sx, sy - 3, font, color, 2.2, 'bottom');
      }
    }
  }

  private renderEditingOverlay(
    ctx: CanvasRenderingContext2D,
    doc: EditableWorldDocument,
    zoom: number,
    selection: WorldSelection,
    hover: HoverPreviewState
  ): void {
    const invZoom = 1 / Math.max(0.35, zoom);

    if (selection.type === 'coastline') {
      const coast = doc.coastlines.find((c) => c.id === selection.id);
      if (coast && coast.points.length >= 3) {
        ctx.save();
        ctx.beginPath();
        traceSmoothClosedPath(ctx, coast.points);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.0 * invZoom;
        ctx.stroke();
        ctx.restore();
      }
    }

    if (hover.activeTool === 'coast-nodes' || hover.activeTool === 'coast-push') {
      const selectedCoastId = selection.type === 'coastline' ? selection.id : hover.hoveredCoastId;
      for (const coast of doc.coastlines) {
        const isFocus = coast.id === selectedCoastId;
        ctx.save();
        ctx.beginPath();
        const pts = coast.points;
        if (pts.length >= 3) {
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.closePath();
        }
        ctx.strokeStyle = isFocus
          ? coast.kind === 'lake'
            ? 'rgba(103, 232, 249, 0.95)'
            : 'rgba(251, 191, 36, 0.92)'
          : 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = (isFocus ? 1.8 : 0.9) * invZoom;
        ctx.stroke();

        if (hover.activeTool === 'coast-nodes') {
          const step = zoom >= 1.5 || isFocus ? 1 : 3;
          const nodeR = (isFocus ? 4.2 : 2.8) * invZoom;
          for (let i = 0; i < pts.length; i += step) {
            const isHovered = hover.hoveredCoastId === coast.id && hover.hoveredNodeIndex === i;
            ctx.beginPath();
            ctx.arc(pts[i][0], pts[i][1], isHovered ? nodeR * 1.55 : nodeR, 0, Math.PI * 2);
            ctx.fillStyle = isHovered ? '#38bdf8' : isFocus ? '#fef08a' : '#e2e8f0';
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2 * invZoom;
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      if (hover.activeTool === 'coast-nodes' && hover.hoveredEdgePoint && hover.hoveredNodeIndex === null) {
        const [ex, ey] = hover.hoveredEdgePoint;
        const r = 5.5 * invZoom;
        ctx.save();
        ctx.beginPath();
        ctx.arc(ex, ey, r, 0, Math.PI * 2);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#052e16';
        ctx.lineWidth = 1.4 * invZoom;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ex - r * 0.5, ey);
        ctx.lineTo(ex + r * 0.5, ey);
        ctx.moveTo(ex, ey - r * 0.5);
        ctx.lineTo(ex, ey + r * 0.5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4 * invZoom;
        ctx.stroke();
        ctx.restore();
      }
    }

    if (
      hover.insideCanvas &&
      (hover.activeTool === 'coast-push' ||
        hover.activeTool === 'biome-brush' ||
        hover.activeTool === 'stamp-erase')
    ) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(hover.worldX, hover.worldY, hover.brushRadius, 0, Math.PI * 2);
      ctx.strokeStyle =
        hover.activeTool === 'stamp-erase'
          ? 'rgba(248, 113, 113, 0.9)'
          : hover.activeTool === 'coast-push'
            ? 'rgba(56, 189, 248, 0.9)'
            : 'rgba(251, 191, 36, 0.9)';
      ctx.lineWidth = 1.6 * invZoom;
      ctx.setLineDash([4 * invZoom, 3 * invZoom]);
      ctx.stroke();
      ctx.restore();
    }

    if (hover.insideCanvas && hover.activeTool === 'stamp-place') {
      const meta = STAMP_BY_KIND[hover.activeStampKind];
      if (meta) {
        const fit = fitStampToLand(
          hover.activeStampKind,
          hover.worldX,
          hover.worldY,
          hover.stampScale,
          doc.coastlines
        );
        const displayScale = fit.allowed ? fit.scale : hover.stampScale;
        const r = Math.max(4 * invZoom, meta.baseWidth * displayScale * 0.45);
        ctx.save();
        ctx.beginPath();
        ctx.arc(hover.worldX, hover.worldY, r, 0, Math.PI * 2);
        if (fit.allowed) {
          ctx.strokeStyle =
            fit.scale < hover.stampScale - 0.03
              ? 'rgba(56, 189, 248, 0.92)' // cyan indicates auto-resized to fit coastline!
              : 'rgba(251, 191, 36, 0.88)';
          ctx.fillStyle =
            fit.scale < hover.stampScale - 0.03
              ? 'rgba(56, 189, 248, 0.16)'
              : 'rgba(251, 191, 36, 0.14)';
        } else {
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
          ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
          ctx.setLineDash([4 * invZoom, 3 * invZoom]);
        }
        ctx.lineWidth = 1.6 * invZoom;
        ctx.fill();
        ctx.stroke();

        if (!fit.allowed) {
          ctx.setLineDash([]);
          const xLen = 5 * invZoom;
          ctx.beginPath();
          ctx.moveTo(hover.worldX - xLen, hover.worldY - xLen);
          ctx.lineTo(hover.worldX + xLen, hover.worldY + xLen);
          ctx.moveTo(hover.worldX + xLen, hover.worldY - xLen);
          ctx.lineTo(hover.worldX - xLen, hover.worldY + xLen);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    if (hover.draftPoints.length > 0) {
      const isClosed =
        hover.activeTool === 'new-land' ||
        hover.activeTool === 'new-lake' ||
        hover.activeTool === 'draw-blocked';
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(hover.draftPoints[0][0], hover.draftPoints[0][1]);
      for (let i = 1; i < hover.draftPoints.length; i++) {
        ctx.lineTo(hover.draftPoints[i][0], hover.draftPoints[i][1]);
      }
      if (hover.insideCanvas) {
        ctx.lineTo(hover.worldX, hover.worldY);
      }
      if (isClosed && hover.draftPoints.length >= 2) {
        ctx.closePath();
        ctx.fillStyle =
          hover.activeTool === 'draw-blocked'
            ? 'rgba(239, 68, 68, 0.22)'
            : hover.activeTool === 'new-lake'
              ? 'rgba(56, 189, 248, 0.25)'
              : 'rgba(134, 239, 172, 0.25)';
        ctx.fill();
      }
      ctx.strokeStyle =
        hover.activeTool === 'draw-blocked'
          ? '#f87171'
          : hover.activeTool === 'draw-river' || hover.activeTool === 'new-lake'
            ? '#38bdf8'
            : '#fbbf24';
      ctx.lineWidth = 2 * invZoom;
      ctx.setLineDash([5 * invZoom, 3 * invZoom]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [dx, dy] of hover.draftPoints) {
        ctx.beginPath();
        ctx.arc(dx, dy, 4 * invZoom, 0, Math.PI * 2);
        ctx.fillStyle = '#fef08a';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2 * invZoom;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderScalebar(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    zoom: number,
    kmPerPx: number
  ): void {
    const targetScreenPx = 96;
    const rawKm = (targetScreenPx / Math.max(0.1, zoom)) * kmPerPx;
    const niceSteps = [5, 10, 25, 50, 100, 200, 400, 500, 800, 1000, 1500, 2000];
    const niceKm = niceSteps.reduce((best, cur) =>
      Math.abs(cur - rawKm) < Math.abs(best - rawKm) ? cur : best
    );
    const barPx = (niceKm / kmPerPx) * zoom;

    ctx.save();
    const bx = viewW - barPx - 20;
    const by = viewH - 52;
    ctx.fillStyle = 'rgba(14, 18, 28, 0.76)';
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 20, barPx + 20, 26, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(218, 182, 114, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.strokeStyle = '#f2dfb8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + barPx, by);
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by + 1);
    ctx.moveTo(bx + barPx, by - 4);
    ctx.lineTo(bx + barPx, by + 1);
    ctx.stroke();

    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillStyle = '#f2dfb8';
    ctx.textAlign = 'center';
    ctx.fillText(`${niceKm.toLocaleString('es-AR')} km`, bx + barPx * 0.5, by - 6);
    ctx.restore();
  }

}
