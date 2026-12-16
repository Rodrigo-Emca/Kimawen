import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..', '..');
const azgaarPath = resolve(repoRoot, 'referencias', '03-mundo-y-backups', 'mundo-maestro-azgaar.map');
const atlasPath = resolve(repoRoot, 'frontend', 'public', 'world', 'world-atlas.json');
const outputPath = resolve(repoRoot, 'frontend', 'public', 'world-editable', 'editable-world.json');

const GRAPH_WIDTH = 1278;
const GRAPH_HEIGHT = 910;
const KM_PER_PX = 4;
const KM2_PER_PX2 = KM_PER_PX * KM_PER_PX;

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Extracts anchor vertices from an Azgaar SVG path (`M x,y C ...` or `M x,y L ...`).
 */
function parseSvgPathVertices(d) {
  const pts = [];
  const tokenRe = /([MmLlCcZz])|(-?\d*\.?\d+(?:e[-+]?\d+)?)/g;
  let cmd = '';
  const nums = [];

  const flush = () => {
    if (!cmd) return;
    if (cmd === 'M' || cmd === 'L') {
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push([nums[i], nums[i + 1]]);
      }
    } else if (cmd === 'C') {
      for (let i = 0; i + 5 < nums.length; i += 6) {
        pts.push([nums[i + 4], nums[i + 5]]);
      }
    }
    nums.length = 0;
  };

  let match;
  while ((match = tokenRe.exec(d)) !== null) {
    if (match[1]) {
      flush();
      cmd = match[1];
    } else if (match[2]) {
      nums.push(Number(match[2]));
    }
  }
  flush();

  // Deduplicate adjacent nearly-identical points
  const cleaned = [];
  for (const pt of pts) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.35) {
      cleaned.push(pt);
    }
  }
  if (
    cleaned.length > 2 &&
    Math.hypot(
      cleaned[0][0] - cleaned[cleaned.length - 1][0],
      cleaned[0][1] - cleaned[cleaned.length - 1][1]
    ) < 0.8
  ) {
    cleaned.pop();
  }
  return cleaned;
}

function pointToSegmentDistSq(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    const px = p[0] - a[0];
    const py = p[1] - a[1];
    return px * px + py * py;
  }
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a[0] + t * dx;
  const projY = a[1] + t * dy;
  const px = p[0] - projX;
  const py = p[1] - projY;
  return px * px + py * py;
}

function douglasPeucker(pts, epsilon) {
  if (pts.length <= 3) return pts;
  const epsSq = epsilon * epsilon;
  let maxDistSq = 0;
  let maxIdx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const dSq = pointToSegmentDistSq(pts[i], first, last);
    if (dSq > maxDistSq) {
      maxDistSq = dSq;
      maxIdx = i;
    }
  }
  if (maxDistSq > epsSq) {
    const left = douglasPeucker(pts.slice(0, maxIdx + 1), epsilon);
    const right = douglasPeucker(pts.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function simplifyClosedPolygon(pts, epsilon) {
  if (pts.length <= 10) return pts.map(([x, y]) => [round2(x), round2(y)]);
  const half = Math.floor(pts.length / 2);
  const a = douglasPeucker(pts.slice(0, half + 1), epsilon);
  const b = douglasPeucker([...pts.slice(half), pts[0]], epsilon);
  const merged = [...a.slice(0, -1), ...b.slice(0, -1)];
  if (merged.length < 6) return pts.map(([x, y]) => [round2(x), round2(y)]);
  return merged.map(([x, y]) => [round2(x), round2(y)]);
}

function polygonArea(pts) {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

function polygonCentroid(pts) {
  if (pts.length === 0) return [0, 0];
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [round2(sx / pts.length), round2(sy / pts.length)];
}

/**
 * Deterministic PRNG for reproducible initial stamp scatter.
 */
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Classifies an Azgaar land grid cell into one of our Image-1 painterly biome IDs.
 */
function classifyBiome(h, temp, prec, y) {
  if (h >= 62 || temp <= -4) return 'snow';
  if (h >= 48) return temp <= 3 ? 'mountain-rock' : 'highland';
  if (temp >= 14 && prec <= 8) return 'desert';
  if (temp >= 12 && prec <= 16) return 'savanna';
  if (temp <= 1) return prec >= 14 ? 'taiga' : 'tundra';
  if (prec >= 30) return temp >= 13 ? 'jungle' : y > 580 && temp < 8 ? 'autumn-dense' : 'forest-dense';
  if (prec >= 17) return y > 580 && temp < 8 ? 'autumn' : 'forest';
  if (prec >= 10) return 'grassland';
  return 'plains';
}

function main() {
  console.log('Leyendo Azgaar .map y world-atlas.json...');
  const mapLines = readFileSync(azgaarPath, 'utf8').split(/\r?\n/);
  const atlas = JSON.parse(readFileSync(atlasPath, 'utf8'));

  const svg = mapLines[123];
  const grid = JSON.parse(mapLines[128]);
  const heights = mapLines[129].split(',').map(Number);
  const precs = mapLines[130].split(',').map(Number);
  const temps = mapLines[133].split(',').map(Number);
  const features = JSON.parse(mapLines[134]);
  const azRivers = JSON.parse(mapLines[154]);
  const azMarkers = JSON.parse(mapLines[157]);
  const azRoutes = JSON.parse(mapLines[159]);

  // 1. Extract 40 vector coastline polygons (36 islands/continents + 4 lakes)
  const pathsLine = mapLines[108];
  const featurePathMatches = [...pathsLine.matchAll(/<path[^>]*d="([^"]+)"[^>]*id="feature_(\d+)"/g)];
  const coastlines = [];

  for (const m of featurePathMatches) {
    const d = m[1];
    const fId = Number(m[2]);
    const feat = features[fId];
    if (!feat) continue;

    const rawPts = parseSvgPathVertices(d);
    const areaRaw = polygonArea(rawPts);
    // Keep slightly finer nodes on medium islands and comfortable editing density on huge continents
    const epsilon = areaRaw > 15000 ? 1.9 : areaRaw > 3000 ? 1.4 : 0.9;
    const points = simplifyClosedPolygon(rawPts, epsilon);
    const kind = feat.type === 'lake' ? 'lake' : 'land';
    const centroid = polygonCentroid(points);

    // Match closest continent name from world-atlas.json for major landmasses
    let label = kind === 'lake' ? `Lago #${fId}` : `Isla #${fId}`;
    let continentId = null;
    if (kind === 'land') {
      let bestCont = null;
      let bestDist = Infinity;
      for (const c of atlas.continents) {
        const cx = c.x * GRAPH_WIDTH;
        const cy = c.y * GRAPH_HEIGHT;
        const dist = Math.hypot(cx - centroid[0], cy - centroid[1]);
        if (dist < bestDist) {
          bestDist = dist;
          bestCont = c;
        }
      }
      if (bestCont && bestDist < 190 && areaRaw > 1200) {
        label = bestCont.name;
        continentId = bestCont.id;
      } else if (bestCont) {
        continentId = bestCont.id;
      }
    }

    coastlines.push({
      id: `coast-${fId}`,
      azgaarFeatureId: fId,
      kind,
      name: label,
      continentId,
      lakeType: feat.group || (kind === 'lake' ? 'freshwater' : undefined),
      points,
    });
  }

  // Sort coastlines so land polygons render first, largest first, then lakes
  coastlines.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'land' ? -1 : 1;
    return polygonArea(b.points) - polygonArea(a.points);
  });

  // 2. Extract 35 region SVG paths from statesBody
  const sbStart = svg.indexOf('id="statesBody"');
  const sbEnd = svg.indexOf('</g>', sbStart);
  const sbContent = svg.slice(sbStart, sbEnd);
  const statePathById = new Map();
  for (const m of sbContent.matchAll(/<path\b([^>]*)>/g)) {
    const attrs = m[1];
    const idM = attrs.match(/id="state(\d+)"/);
    const dM = attrs.match(/d="([^"]+)"/);
    if (idM && dM) {
      statePathById.set(Number(idM[1]), dM[1]);
    }
  }

  const regions = atlas.regions.map((r) => ({
    ...r,
    wx: round2(r.x * GRAPH_WIDTH),
    wy: round2(r.y * GRAPH_HEIGHT),
    svgPath: statePathById.get(r.azgaarStateId) ?? '',
  }));

  // Extract stateBorders path for crisp dashed borders
  const borderStart = svg.indexOf('id="stateBorders"');
  const borderEnd = svg.indexOf('</g>', borderStart);
  const borderContent = borderStart !== -1 && borderEnd !== -1 ? svg.slice(borderStart, borderEnd) : '';
  const stateBorderPaths = [...borderContent.matchAll(/d="([^"]+)"/g)].map((m) => m[1]);

  // 3. Extract 197 rivers (both centerline points for editing & metadata)
  const rvStart = svg.indexOf('id="rivers"');
  const rvEnd = svg.indexOf('<g id="relief"', rvStart);
  const rvContent = rvStart !== -1 && rvEnd !== -1 ? svg.slice(rvStart, rvEnd) : '';
  const riverSvgById = new Map();
  for (const m of rvContent.matchAll(/<path[^>]*id="river(\d+)"[^>]*d="([^"]+)"/g)) {
    riverSvgById.set(Number(m[1]), m[2]);
  }

  const rivers = azRivers
    .map((rv) => {
      const svgPath = riverSvgById.get(rv.i) ?? '';
      if (!svgPath) return null;
      return {
        id: `river-${rv.i}`,
        name: rv.name ? `${rv.name} (${rv.type || 'Río'})` : `Río #${rv.i}`,
        width: round2(Math.max(0.7, Math.min(3.5, (rv.width || 0.2) * 2.2))),
        discharge: rv.discharge || 0,
        lengthKm: round2((rv.length || 0) * KM_PER_PX),
        svgPath,
        points: [], // User-drawn rivers use `points`; imported rivers render crisp Azgaar `svgPath`
      };
    })
    .filter(Boolean);

  // 4. Generate painterly biome strokes from the 4,193 land grid cells (subsampled cleanly for fast paint canvas init)
  const biomeStrokes = [];
  const stamps = [];
  const rng = createRng(889299812);

  // Spatial grid to avoid stacking stamps too tightly
  const stampGrid = new Set();
  const occupyStampCell = (x, y, spacing) => {
    const gx = Math.floor(x / spacing);
    const gy = Math.floor(y / spacing);
    const key = `${gx},${gy}`;
    if (stampGrid.has(key)) return false;
    stampGrid.add(key);
    return true;
  };

  let stampCounter = 1;
  for (let i = 0; i < grid.points.length; i++) {
    const h = heights[i];
    if (h < 20) continue; // Ocean
    const [x, y] = grid.points[i];
    if (x < 0 || x > GRAPH_WIDTH || y < 0 || y > GRAPH_HEIGHT) continue;
    const temp = temps[i];
    const prec = precs[i];
    const biome = classifyBiome(h, temp, prec, y);

    // Every land cell contributes a soft biome paint dab
    biomeStrokes.push({
      x: round2(x),
      y: round2(y),
      r: round2(biome === 'snow' || biome === 'mountain-rock' ? 14 : 18),
      biome,
      opacity: 0.72,
    });

    // Populate initial relief stamps (mountains, hills, forests) from real Azgaar geography
    if (h >= 62) {
      if (occupyStampCell(x, y, 16)) {
        stamps.push({
          id: `stamp-${stampCounter++}`,
          kind: 'mountain-snow',
          x: round2(x + (rng() - 0.5) * 4),
          y: round2(y + (rng() - 0.5) * 3),
          scale: round2(0.85 + ((h - 62) / 32) * 0.6 + rng() * 0.2),
          label: '',
        });
      }
    } else if (h >= 50) {
      if (occupyStampCell(x, y, 15)) {
        stamps.push({
          id: `stamp-${stampCounter++}`,
          kind: temp <= 2 ? 'mountain-snow' : 'mountain-rock',
          x: round2(x + (rng() - 0.5) * 4),
          y: round2(y + (rng() - 0.5) * 3),
          scale: round2(0.75 + rng() * 0.35),
          label: '',
        });
      }
    } else if (h >= 38) {
      if (rng() < 0.55 && occupyStampCell(x, y, 14)) {
        stamps.push({
          id: `stamp-${stampCounter++}`,
          kind: biome === 'desert' ? 'desert-mesa' : 'hills',
          x: round2(x + (rng() - 0.5) * 4),
          y: round2(y + (rng() - 0.5) * 3),
          scale: round2(0.7 + rng() * 0.35),
          label: '',
        });
      }
    }
  }

  // Curated Special Named Forests (Punto 6):
  // Regular forests render organically in the terrain canopy layer; forest stamps mark iconic named woodlands!
  const SPECIAL_FOREST_NAMES = {
    'forest-pine': ['Bosque de los Espectros', 'Bosque de las Brumas', 'Senda de los Ancestros', 'Pinar de las Sombras'],
    'forest-autumn': ['Bosque Rubí', 'Arboleda de Ámbar', 'Bosque Carmesí', 'Bosque de Ceniza', 'Bosque Dorado'],
    'forest-deciduous': ['Espesura del Alba', 'Bosque Susurrante', 'Bosque del Eco'],
    'forest-snow': ['Pinar de Escarcha', 'Arboleda Helada'],
    'forest-jungle': ['Selva Esmeralda', 'Selva de Jade'],
  };
  const forestCandidates = [];
  for (let i = 0; i < grid.points.length; i++) {
    const h = heights[i];
    if (h < 20 || h >= 38) continue;
    const [x, y] = grid.points[i];
    if (x < 25 || x > GRAPH_WIDTH - 25 || y < 25 || y > GRAPH_HEIGHT - 25) continue;
    const temp = temps[i];
    const prec = precs[i];
    const biome = classifyBiome(h, temp, prec, y);
    if (
      biome !== 'forest-dense' &&
      biome !== 'forest' &&
      biome !== 'taiga' &&
      biome !== 'jungle' &&
      biome !== 'autumn' &&
      biome !== 'autumn-dense'
    ) {
      continue;
    }
    const kind =
      biome === 'taiga'
        ? temp <= 0
          ? 'forest-snow'
          : 'forest-pine'
        : biome === 'jungle'
          ? 'forest-jungle'
          : biome === 'autumn' || biome === 'autumn-dense'
            ? 'forest-autumn'
            : biome === 'forest-dense'
              ? 'forest-pine'
              : 'forest-deciduous';
    forestCandidates.push({ x, y, kind });
  }

  // Helper to find nearest Azgaar grid cell for biome-aware cave selection
  const findNearestGridIdx = (wx, wy) => {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < grid.points.length; i++) {
      const dx = grid.points[i][0] - wx;
      const dy = grid.points[i][1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  };

  // Add volcanoes and biome-matched caves from real Azgaar markers!
  const initialEvents = [];
  for (const mk of azMarkers) {
    if (mk.type === 'volcanoes') {
      stamps.push({
        id: `stamp-${stampCounter++}`,
        kind: 'volcano',
        x: round2(mk.x),
        y: round2(mk.y),
        scale: 1.05,
        label: mk.name || 'Volcán',
      });
    } else if (mk.type === 'caves' || mk.type === 'dungeons' || mk.type === 'mines') {
      const gi = findNearestGridIdx(mk.x, mk.y);
      const gh = heights[gi];
      const gt = temps[gi];
      const gp = precs[gi];
      const biome = gh < 20 ? 'sea' : classifyBiome(gh, gt, gp, mk.y);
      let caveKind = 'cave';
      if (biome === 'sea') {
        caveKind = 'cave-sea';
      } else if (biome === 'snow' || biome === 'tundra' || gh >= 52 || gt <= 1) {
        caveKind = 'cave-snow';
      } else if (
        biome === 'forest' ||
        biome === 'forest-dense' ||
        biome === 'jungle' ||
        biome === 'autumn' ||
        biome === 'autumn-dense' ||
        biome === 'taiga'
      ) {
        caveKind = 'cave-forest';
      }
      stamps.push({
        id: `stamp-${stampCounter++}`,
        kind: caveKind,
        x: round2(mk.x),
        y: round2(mk.y),
        scale: 0.78,
        label: mk.name || (mk.type === 'caves' ? 'Cueva' : mk.type === 'mines' ? 'Mina' : 'Mazmorra'),
      });
    } else if (mk.type === 'ruins' || mk.type === 'battlefields' || mk.type === 'portals' || mk.type === 'rifts') {
      initialEvents.push({
        id: `event-az-${mk.i}`,
        name: mk.name || `Evento ${mk.type}`,
        category: mk.type === 'battlefields' ? 'combate' : mk.type === 'portals' || mk.type === 'rifts' ? 'historia' : 'exploracion',
        wx: round2(mk.x),
        wy: round2(mk.y),
        radius: 18,
        active: true,
        description: mk.note || `Punto de interés importado (${mk.type}).`,
      });
    }
  }

  // 5. Merge routes from world-atlas.json + Azgaar geometry
  const azRouteById = new Map(azRoutes.map((r) => [r.i, r]));
  const routes = atlas.routes.map((r) => {
    const az = azRouteById.get(r.azgaarRouteId);
    const pts = az?.points
      ? az.points.map((p) => [round2(p[0]), round2(p[1])])
      : Array.isArray(r.points)
        ? r.points.map((p) => [round2(p[0] * GRAPH_WIDTH), round2(p[1] * GRAPH_HEIGHT)])
        : [];
    return {
      id: r.id,
      name: r.name || `Ruta ${r.azgaarRouteId ?? r.id}`,
      routeType: r.routeType || 'road_secondary',
      lengthKm: r.lengthKm || 0,
      fromSettlementId: r.fromSettlementId ?? null,
      toSettlementId: r.toSettlementId ?? null,
      blocked: false,
      points: pts,
    };
  });

  // 6. Settlements & Continents from world-atlas.json (preserving Spanish edits)
  const continents = atlas.continents.map((c) => ({
    ...c,
    wx: round2(c.x * GRAPH_WIDTH),
    wy: round2(c.y * GRAPH_HEIGHT),
  }));

  const settlements = atlas.settlements.map((s) => ({
    ...s,
    wx: round2(s.x * GRAPH_WIDTH),
    wy: round2(s.y * GRAPH_HEIGHT),
  }));

function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointOnLand(x, y, coastlines) {
  let inLand = false;
  for (const c of coastlines) {
    if (c.points.length < 3) continue;
    if (c.kind === 'land' && !inLand && pointInPolygon(x, y, c.points)) inLand = true;
    else if (c.kind === 'lake' && pointInPolygon(x, y, c.points)) return false;
  }
  return inLand;
}

function computeLandClearance(x, y, coastlines) {
  if (!isPointOnLand(x, y, coastlines)) return -1;
  let minD2 = Infinity;
  for (const c of coastlines) {
    const pts = c.points;
    if (pts.length < 3) continue;
    for (let i = 0; i < pts.length; i++) {
      const d2 = pointToSegmentDistSq([x, y], pts[i], pts[(i + 1) % pts.length]);
      if (d2 < minD2) minD2 = d2;
    }
  }
  return minD2 === Infinity ? 0 : Math.sqrt(minD2);
}

const STAMP_FIT_RULES = {
  'mountain-snow': { baseWidth: 34, aspectRatio: 0.74, anchorY: 0.78, minScale: 0.36, placement: 'land-only' },
  'mountain-rock': { baseWidth: 32, aspectRatio: 0.69, anchorY: 0.78, minScale: 0.36, placement: 'land-only' },
  volcano: { baseWidth: 30, aspectRatio: 0.75, anchorY: 0.82, minScale: 0.38, placement: 'land-only' },
  hills: { baseWidth: 26, aspectRatio: 0.56, anchorY: 0.76, minScale: 0.35, placement: 'land-only' },
  'desert-mesa': { baseWidth: 28, aspectRatio: 0.71, anchorY: 0.80, minScale: 0.36, placement: 'land-only' },
  cave: { baseWidth: 11.5, aspectRatio: 0.80, anchorY: 0.82, minScale: 0.40, placement: 'any' },
  'cave-forest': { baseWidth: 11.5, aspectRatio: 0.82, anchorY: 0.82, minScale: 0.40, placement: 'any' },
  'cave-snow': { baseWidth: 11.5, aspectRatio: 0.82, anchorY: 0.82, minScale: 0.40, placement: 'any' },
  'cave-sea': { baseWidth: 12.5, aspectRatio: 0.80, anchorY: 0.80, minScale: 0.40, placement: 'any' },
  'forest-pine': { baseWidth: 20, aspectRatio: 0.90, anchorY: 0.82, minScale: 0.36, placement: 'land-only' },
  'forest-deciduous': { baseWidth: 20, aspectRatio: 0.87, anchorY: 0.82, minScale: 0.36, placement: 'land-only' },
  'forest-autumn': { baseWidth: 20, aspectRatio: 0.86, anchorY: 0.82, minScale: 0.36, placement: 'land-only' },
  'forest-snow': { baseWidth: 20, aspectRatio: 0.88, anchorY: 0.82, minScale: 0.36, placement: 'land-only' },
  'forest-jungle': { baseWidth: 20, aspectRatio: 0.83, anchorY: 0.82, minScale: 0.36, placement: 'land-only' },
  fortress: { baseWidth: 22, aspectRatio: 0.88, anchorY: 0.84, minScale: 0.36, placement: 'land-only' },
};

function isStampFootprintOnLand(kind, x, y, scale, coastlines) {
  const rule = STAMP_FIT_RULES[kind];
  if (!rule || rule.placement === 'any') return true;
  const w = rule.baseWidth * scale;
  const h = w * rule.aspectRatio;
  const topY = y - h * rule.anchorY;
  const botY = y + h * (1 - rule.anchorY);
  const halfW = w * 0.45;
  const pts = [
    [x, y],
    [x, topY],
    [x - halfW * 0.72, topY + h * 0.25],
    [x + halfW * 0.72, topY + h * 0.25],
    [x - halfW, y - h * 0.26],
    [x + halfW, y - h * 0.26],
    [x - halfW * 0.85, y],
    [x + halfW * 0.85, y],
    [x, botY],
  ];
  for (const [px, py] of pts) {
    if (!isPointOnLand(px, py, coastlines)) return false;
  }
  return true;
}

function fitStampToLand(kind, x, y, desiredScale, coastlines) {
  const rule = STAMP_FIT_RULES[kind];
  if (!rule || rule.placement === 'any') return { allowed: true, scale: round2(desiredScale), clearance: Infinity };
  const clearance = computeLandClearance(x, y, coastlines);
  if (clearance < 1.0) return { allowed: false, scale: 0, clearance };
  const target = Math.max(rule.minScale, desiredScale);
  if (isStampFootprintOnLand(kind, x, y, target, coastlines)) {
    return { allowed: true, scale: round2(target), clearance };
  }
  if (!isStampFootprintOnLand(kind, x, y, rule.minScale, coastlines)) {
    return { allowed: false, scale: 0, clearance };
  }
  let lo = rule.minScale;
  let hi = target;
  for (let iter = 0; iter < 9; iter++) {
    const mid = (lo + hi) * 0.5;
    if (isStampFootprintOnLand(kind, x, y, mid, coastlines)) lo = mid;
    else hi = mid;
  }
  return { allowed: true, scale: round2(lo), clearance };
}

  // Pick up to 16 well-spaced inland special forests with epic names
  const placedSpecialForests = [];
  const scoredForests = forestCandidates
    .map((c) => ({ ...c, fit: fitStampToLand(c.kind, c.x, c.y, 0.95, coastlines) }))
    .filter((c) => c.fit.allowed && c.fit.scale >= 0.78 && c.fit.clearance >= 12)
    .sort((a, b) => b.fit.clearance - a.fit.clearance);

  const nameCursor = {};
  for (const cand of scoredForests) {
    const names = SPECIAL_FOREST_NAMES[cand.kind] || [];
    const idx = nameCursor[cand.kind] || 0;
    if (idx >= names.length) continue;
    const tooClose = placedSpecialForests.some((p) => Math.hypot(p.x - cand.x, p.y - cand.y) < 72);
    if (tooClose) continue;
    const label = names[idx];
    nameCursor[cand.kind] = idx + 1;
    const st = {
      id: `stamp-special-forest-${placedSpecialForests.length + 1}`,
      kind: cand.kind,
      x: round2(cand.x),
      y: round2(cand.y),
      scale: round2(Math.min(1.05, cand.fit.scale)),
      label,
    };
    placedSpecialForests.push(st);
    stamps.push(st);
  }

  // Add 3 curated Marine Grottos (cave-sea) directly along real maritime routes in open sea
  const seaCaveNames = ['Gruta del Abismo', 'Cueva de los Corsarios', 'Caverna de la Marea'];
  const seaRoutes = routes.filter((r) => r.routeType === 'sea_route' && r.points.length >= 5);
  const placedSeaCaves = [];
  for (const sr of seaRoutes) {
    if (placedSeaCaves.length >= seaCaveNames.length) break;
    const mid = sr.points[Math.floor(sr.points.length * 0.5)];
    if (!mid || isPointOnLand(mid[0], mid[1], coastlines)) continue;
    const tooClose = placedSeaCaves.some((p) => Math.hypot(p.x - mid[0], p.y - mid[1]) < 220);
    if (tooClose) continue;
    const st = {
      id: `stamp-sea-cave-${placedSeaCaves.length + 1}`,
      kind: 'cave-sea',
      x: round2(mid[0]),
      y: round2(mid[1]),
      scale: 0.82,
      label: seaCaveNames[placedSeaCaves.length],
    };
    placedSeaCaves.push(st);
    stamps.push(st);
  }

function reconcileStampsToCoastlines(stamps, coastlines) {
  const offsets = [[3,0],[-3,0],[0,3],[0,-3],[2.5,2.5],[-2.5,2.5],[2.5,-2.5],[-2.5,-2.5],[6,0],[-6,0],[0,6],[0,-6]];
  const out = [];
  let resizedCount = 0;
  let removedCount = 0;
  for (const st of stamps) {
    const rule = STAMP_FIT_RULES[st.kind];
    if (!rule || rule.placement === 'any') {
      out.push(st);
      continue;
    }
    const fit = fitStampToLand(st.kind, st.x, st.y, st.scale, coastlines);
    if (fit.allowed) {
      if (fit.scale < st.scale) resizedCount++;
      out.push({ ...st, scale: fit.scale });
      continue;
    }
    let best = null;
    for (const [ox, oy] of offsets) {
      const nx = round2(st.x + ox);
      const ny = round2(st.y + oy);
      const c = fitStampToLand(st.kind, nx, ny, st.scale, coastlines);
      if (c.allowed && (!best || c.clearance > best.clearance)) {
        best = { x: nx, y: ny, scale: c.scale, clearance: c.clearance };
      }
    }
    if (best) {
      resizedCount++;
      out.push({ ...st, x: best.x, y: best.y, scale: best.scale });
    } else {
      removedCount++;
    }
  }
  return { stamps: out, resizedCount, removedCount };
}

  // Reconcile all land-only stamps against coastline limits (Punto 7)
  const reconciled = reconcileStampsToCoastlines(stamps, coastlines);
  const finalStamps = reconciled.stamps;

  // Calculate live initial land area from vector coastlines
  let landPx2 = 0;
  for (const c of coastlines) {
    const a = polygonArea(c.points);
    landPx2 += c.kind === 'land' ? a : -a;
  }
  const landAreaKm2 = Math.round(Math.max(0, landPx2) * KM2_PER_PX2);
  const totalAreaKm2 = GRAPH_WIDTH * GRAPH_HEIGHT * KM2_PER_PX2;

  const editableWorld = {
    schemaVersion: 'kimawen-editable-world-v1',
    updatedAt: new Date().toISOString(),
    world: {
      ...atlas.world,
      graphWidth: GRAPH_WIDTH,
      graphHeight: GRAPH_HEIGHT,
      distanceScaleKmPerPx: KM_PER_PX,
      widthKm: GRAPH_WIDTH * KM_PER_PX,
      heightKm: GRAPH_HEIGHT * KM_PER_PX,
      totalAreaKm2,
      landAreaKm2,
    },
    coastlines,
    biomeStrokes,
    stamps: finalStamps,
    rivers,
    continents,
    regions,
    stateBorderPaths,
    settlements,
    routes,
    blockedZones: [],
    events: initialEvents,
  };

  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(editableWorld), 'utf8');

  const totalNodes = coastlines.reduce((acc, c) => acc + c.points.length, 0);
  console.log('¡Mundo editable generado con éxito!');
  console.log({
    outputPath,
    coastlines: coastlines.length,
    totalCoastlineNodes: totalNodes,
    biomeStrokes: biomeStrokes.length,
    stamps: finalStamps.length,
    stampsResizedOrNudged: reconciled.resizedCount,
    stampsRemovedInWater: reconciled.removedCount,
    rivers: rivers.length,
    regions: regions.length,
    settlements: settlements.length,
    routes: routes.length,
    events: initialEvents.length,
    landAreaKm2,
    landPercent: ((landAreaKm2 / totalAreaKm2) * 100).toFixed(1) + '%',
  });
}

main();
