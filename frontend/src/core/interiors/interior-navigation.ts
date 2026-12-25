import type {
  InteriorMapDefinition,
  InteriorPortal,
  ScenePoint2D,
  WalkableRegion,
} from './types';

/**
 * Comprueba si el punto `(x, y)` cae dentro de un polígono convexo o simple (ray-casting exacto).
 */
export function isPointInPolygon(
  x: number,
  y: number,
  polygon: readonly ScenePoint2D[]
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Encuentra la región caminable activa que contiene `(x, y)` (priorizando escaleras sobre pisos
 * cuando el jugador está subiendo/bajando entre niveles).
 */
export function findWalkableRegionAt(
  map: InteriorMapDefinition,
  x: number,
  y: number
): WalkableRegion | null {
  let fallback: WalkableRegion | null = null;
  for (let i = 0; i < map.walkableRegions.length; i += 1) {
    const region = map.walkableRegions[i];
    if (isPointInPolygon(x, y, region.polygon)) {
      if (region.kind === 'floor' || region.kind === 'bridge') {
        return region;
      }
      fallback = region;
    }
  }
  return fallback;
}

export function isPointWalkableInInterior(
  map: InteriorMapDefinition,
  x: number,
  y: number
): boolean {
  for (let i = 0; i < map.walkableRegions.length; i += 1) {
    if (isPointInPolygon(x, y, map.walkableRegions[i].polygon)) {
      return true;
    }
  }
  return false;
}

export function isOnLadderInInterior(
  map: InteriorMapDefinition,
  x: number,
  y: number
): boolean {
  let inLadder = false;
  let inFloor = false;
  for (let i = 0; i < map.walkableRegions.length; i += 1) {
    const r = map.walkableRegions[i];
    if (!isPointInPolygon(x, y, r.polygon)) continue;
    if (r.kind === 'ladder') inLadder = true;
    else inFloor = true;
  }
  return inLadder && !inFloor;
}

/**
 * Resuelve el desplazamiento continuo del jugador en un mapa interior con deslizamiento suave
 * contra barandas, bordes de plataformas, puentes, escaleras y paredes de la casa.
 */
export function resolveInteriorMovement(
  map: InteriorMapDefinition,
  fromX: number,
  fromY: number,
  dx: number,
  dy: number
): { x: number; y: number; blocked: boolean; onLadder: boolean } {
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-5) {
    return {
      x: fromX,
      y: fromY,
      blocked: false,
      onLadder: isOnLadderInInterior(map, fromX, fromY),
    };
  }

  const maxStep = 6;
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const stepX = dx / steps;
  const stepY = dy / steps;

  let curX = fromX;
  let curY = fromY;
  let blocked = false;

  for (let i = 0; i < steps; i += 1) {
    const candX = curX + stepX;
    const candY = curY + stepY;

    if (isPointWalkableInInterior(map, candX, candY)) {
      curX = candX;
      curY = candY;
      continue;
    }

    // Deslizamiento suave por ejes cardinales + diagonales isométricas (±26.5°) para abrazar barandas
    const slideCandidates: [number, number][] = [
      [curX + stepX, curY],
      [curX, curY + stepY],
    ];
    const stepLen = Math.hypot(stepX, stepY);
    const isoAngle = Math.atan(0.52); // ~27.5° (pendiente natural de barandas isométricas)
    const dirAngles = [isoAngle, -isoAngle, Math.PI - isoAngle, -Math.PI + isoAngle];
    for (const ang of dirAngles) {
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const proj = stepX * ux + stepY * uy;
      if (proj > stepLen * 0.25) {
        slideCandidates.push([curX + ux * proj, curY + uy * proj]);
      }
    }

    let moved = false;
    let bestProgress = -Infinity;
    let bestX = curX;
    let bestY = curY;

    for (const [sx, sy] of slideCandidates) {
      if (!isPointWalkableInInterior(map, sx, sy)) continue;
      const prog = (sx - curX) * stepX + (sy - curY) * stepY;
      if (prog > bestProgress) {
        bestProgress = prog;
        bestX = sx;
        bestY = sy;
        moved = true;
      }
    }

    if (moved) {
      curX = bestX;
      curY = bestY;
    } else {
      blocked = true;
      break;
    }
  }

  return {
    x: curX,
    y: curY,
    blocked,
    onLadder: isOnLadderInInterior(map, curX, curY),
  };
}

/**
 * Encuentra el portal más cercano dentro de su radio de interacción (`[E]` / clic).
 */
export function findNearbyInteriorPortal(
  map: InteriorMapDefinition,
  x: number,
  y: number
): InteriorPortal | null {
  let closest: InteriorPortal | null = null;
  let bestDist = Infinity;

  for (const portal of map.portals) {
    const d = Math.hypot(x - portal.x, y - portal.y);
    if (d <= portal.interactRadius && d < bestDist) {
      bestDist = d;
      closest = portal;
    }
  }
  return closest;
}

/**
 * Comprueba si el jugador pisó directamente el umbral de disparo automático de un portal.
 */
export function findTriggeredInteriorPortal(
  map: InteriorMapDefinition,
  x: number,
  y: number
): InteriorPortal | null {
  for (const portal of map.portals) {
    const d = Math.hypot(x - portal.x, y - portal.y);
    if (d <= portal.triggerRadius) {
      return portal;
    }
  }
  return null;
}

/**
 * Encuentra un portal cercano a un clic directo en coordenadas de escena.
 */
export function findPortalAtSceneClick(
  map: InteriorMapDefinition,
  clickX: number,
  clickY: number
): InteriorPortal | null {
  for (const portal of map.portals) {
    if (Math.hypot(clickX - portal.x, clickY - portal.y) <= portal.interactRadius * 0.9) {
      return portal;
    }
  }
  return null;
}
