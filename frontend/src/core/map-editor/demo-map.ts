import { getAssetById } from '../../assets/library';
import { isTileInsideMapShape } from './hex-bounds';
import { createMapDocument, getElevationAt, getTerrainAt } from './map-factory';
import {
  paintTerrainBrush,
  paintTerrainTile,
  paintTerrainTriangle,
  placeObject,
  setElevationTile,
  setRampTile,
} from './map-operations';
import {
  DEFAULT_MAP_SIZE,
  type MapDocument,
  type ObjectRotation,
  type RampDirection,
} from './types';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function tryPlaceAsset(
  map: MapDocument,
  assetId: string,
  x: number,
  y: number,
  rotation: ObjectRotation = 0
): boolean {
  const asset = getAssetById(assetId);
  if (!asset) return false;
  return (
    placeObject(map, {
      assetId: asset.id,
      x,
      y,
      footprint: asset.footprint,
      rotation,
    }) !== null
  );
}

/**
 * Suaviza automáticamente los escalones a 90° de un terreno (ej. río/agua)
 * pintando mitades triangulares de 45° en las esquinas cóncavas del contorno.
 */
function bevelTerrainEdges(
  map: MapDocument,
  targetTerrainIds: readonly string[],
  allowedBaseTerrains?: readonly string[]
): void {
  const targetSet = new Set(targetTerrainIds);
  const allowedBaseSet = allowedBaseTerrains ? new Set(allowedBaseTerrains) : null;
  const snapshot: string[] = [];

  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      snapshot.push(getTerrainAt(map, x, y) ?? map.baseTerrainId);
    }
  }

  const at = (x: number, y: number): string | null => {
    if (!isTileInsideMapShape(map, x, y)) return null;
    return snapshot[y * map.width + x];
  };

  for (let y = 1; y < map.height - 1; y += 1) {
    for (let x = 1; x < map.width - 1; x += 1) {
      if (!isTileInsideMapShape(map, x, y)) continue;
      const current = at(x, y);
      if (!current || targetSet.has(current)) continue;
      if (allowedBaseSet && !allowedBaseSet.has(current)) continue;

      const n = at(x, y - 1);
      const s = at(x, y + 1);
      const w = at(x - 1, y);
      const e = at(x + 1, y);

      const nHit = n !== null && targetSet.has(n);
      const sHit = s !== null && targetSet.has(s);
      const wHit = w !== null && targetSet.has(w);
      const eHit = e !== null && targetSet.has(e);

      if (nHit && wHit && !sHit && !eHit && n) {
        paintTerrainTriangle(map, x, y, 'nw', n);
      } else if (nHit && eHit && !sHit && !wHit && n) {
        paintTerrainTriangle(map, x, y, 'ne', n);
      } else if (sHit && wHit && !nHit && !eHit && s) {
        paintTerrainTriangle(map, x, y, 'sw', s);
      } else if (sHit && eHit && !nHit && !wHit && s) {
        paintTerrainTriangle(map, x, y, 'se', s);
      }
    }
  }
}

/**
 * Traza un camino orgánico de tierra entre una polilínea de puntos de control.
 */
function paintOrganicTrail(
  map: MapDocument,
  points: ReadonlyArray<[number, number]>,
  halfWidth = 1.15,
  terrainId = 'terrain-dirt-path'
): void {
  for (let s = 0; s < points.length - 1; s += 1) {
    const [x0, y0] = points[s];
    const [x1, y1] = points[s + 1];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist * 2.5));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const r = Math.ceil(halfWidth);
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const tx = Math.round(px) + dx;
          const ty = Math.round(py) + dy;
          if (!isTileInsideMapShape(map, tx, ty)) continue;
          const d = Math.hypot(tx + 0.5 - px, ty + 0.5 - py);
          if (d <= halfWidth) {
            const cur = getTerrainAt(map, tx, ty);
            if (cur !== 'terrain-water-river' && cur !== 'terrain-water-pond') {
              paintTerrainTile(map, tx, ty, terrainId);
            }
          }
        }
      }
    }
  }
}

/**
 * Convierte coordenadas en plano de pantalla isométrica fija (45°) a mundo `(x, y)`:
 * - `u` = derecha visual, `v` = abajo visual.
 */
function screenUVToWorld(cx: number, cy: number, u: number, v: number): [number, number] {
  return [
    Math.round(cx + (u + v) * Math.SQRT1_2),
    Math.round(cy + (v - u) * Math.SQRT1_2),
  ];
}

function worldToScreenUV(cx: number, cy: number, x: number, y: number): { u: number; v: number } {
  const dx = x - cx;
  const dz = y - cy;
  return {
    u: (dx - dz) * Math.SQRT1_2,
    v: (dx + dz) * Math.SQRT1_2,
  };
}

/**
 * Genera el mapa jugable inicial rediseñado en silueta hexagonal 80×80:
 * «El Claro del Árbol-Refugio» (basado en `mapa-inicial-completo.jpg`):
 * - Cráter de caída hundido al Noroeste (punto de spawn del viajero) con rampa y sendero.
 * - Gran Árbol-Refugio ancestral en el centro, fogata animada con luz cálida, cofre con musgo,
 *   huerta inicial y tocón con hacha.
 * - Riscos y mesetas rocosas (+1 / +2) al Norte, Oeste y Noreste cerrando el hexágono.
 * - Río ancho en diagonal al Sureste con muelle viejo y puente de madera roto infranqueable,
 *   dejando ver la cabaña abandonada y un farol cálido en la orilla opuesta.
 */
export function createStarterValleyMap(
  width = DEFAULT_MAP_SIZE,
  height = DEFAULT_MAP_SIZE
): MapDocument {
  const map = createMapDocument({
    id: 'kimawen-parcela-inicial',
    name: 'El Claro del Árbol-Refugio',
    width,
    height,
    shape: 'hex',
    baseTerrainId: 'terrain-grass-warm',
  });

  const cx = width * 0.5;
  const cy = height * 0.5;
  const scale = Math.min(width, height) / 80;
  const rand = createSeededRandom(202625);

  const uv = (u: number, v: number): [number, number] =>
    screenUVToWorld(cx, cy, u * scale, v * scale);

  // ── 1. Pradera con flores silvestres orgánicas ─────────────────────────────
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      if (!isTileInsideMapShape(map, x, y)) continue;
      const wave = Math.sin(x * 0.23) * Math.cos(y * 0.19) + Math.sin((x + y) * 0.13) * 0.35;
      if (wave > 0.38 && rand() > 0.32) {
        paintTerrainTile(map, x, y, 'terrain-grass-flowers');
      }
    }
  }

  // ── 2. Relieve: Mesetas y Riscos (Norte, Oeste y Noreste) + Cráter Noroeste ─
  const [craterX, craterY] = uv(-19, -15);
  const craterRadius = Math.max(3.2, 4.3 * scale);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isTileInsideMapShape(map, x, y)) continue;
      const { u, v } = worldToScreenUV(cx, cy, x + 0.5, y + 0.5);
      const su = u / scale;
      const sv = v / scale;

      // Cráter hundido (-1) al Noroeste (spawn del jugador)
      const distCrater = Math.hypot(x + 0.5 - craterX, y + 0.5 - craterY);
      if (distCrater <= craterRadius) {
        setElevationTile(map, x, y, -1);
        paintTerrainTile(
          map,
          x,
          y,
          distCrater < craterRadius * 0.68 ? 'terrain-dirt-path' : 'terrain-shore-sand'
        );
        continue;
      }

      // Risco Norte detrás del Gran Árbol-Refugio (+1 y cumbre +2)
      const northCliffLine = -19.5 + Math.sin(su * 0.16) * 2.4 + Math.cos(su * 0.31) * 1.1;
      if (sv < northCliffLine && su > -12 && su < 22) {
        const deepNorth = sv < northCliffLine - 5.5 && su > -5 && su < 16;
        setElevationTile(map, x, y, deepNorth ? 2 : 1);
        continue;
      }

      // Risco / meseta Oeste (borde izquierdo de la pradera fértil)
      const westCliffLine = -23.5 + Math.sin(sv * 0.22) * 2.0;
      if (su < westCliffLine && sv > -3 && sv < 13) {
        setElevationTile(map, x, y, 1);
        continue;
      }

      // Espolón rocoso Noreste (sobre el camino noreste)
      const neRidge = su > 19.5 + Math.sin(sv * 0.2) * 1.8 && sv > -15 && sv < 1;
      if (neRidge) {
        setElevationTile(map, x, y, 1);
      }
    }
  }

  // Rampa de salida desde el cráter hundido (-1 -> 0) hacia el sendero sudeste
  const craterExitTiles: Array<{ x: number; y: number; upDir: RampDirection }> = [
    { x: craterX + Math.round(craterRadius) - 1, y: craterY + 1, upDir: 'e' },
    { x: craterX + Math.round(craterRadius) - 1, y: craterY + 2, upDir: 'e' },
  ];
  for (const r of craterExitTiles) {
    if (isTileInsideMapShape(map, r.x, r.y)) {
      setElevationTile(map, r.x, r.y, -1);
      setRampTile(map, r.x, r.y, r.upDir);
      paintTerrainTile(map, r.x, r.y, 'terrain-dirt-path');
      // Garantizamos piso plano nivel 0 justo al salir de la rampa
      if (isTileInsideMapShape(map, r.x + 1, r.y)) {
        setElevationTile(map, r.x + 1, r.y, 0);
        paintTerrainTile(map, r.x + 1, r.y, 'terrain-dirt-path');
      }
    }
  }

  // Spawn oficial dentro del cráter estelar (nivel -1)
  map.spawnPoint = { x: craterX, y: craterY };

  // ── 3. Río ancho en diagonal al Sureste (frontera orgánica de borde a borde)
  const riverCenterV = (su: number): number =>
    17.5 - (su - 4) * 0.22 + Math.sin(su * 0.14) * 2.1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isTileInsideMapShape(map, x, y)) continue;
      const { u, v } = worldToScreenUV(cx, cy, x + 0.5, y + 0.5);
      const su = u / scale;
      const sv = v / scale;
      const rV = riverCenterV(su);
      const distRiver = Math.abs(sv - rV);

      if (distRiver <= 2.55) {
        setElevationTile(map, x, y, 0);
        paintTerrainTile(map, x, y, 'terrain-water-river');
      } else if (distRiver <= 3.45) {
        if (getElevationAt(map, x, y) === 0) {
          paintTerrainTile(map, x, y, 'terrain-shore-sand');
        }
      }
    }
  }

  // Suavizamos curvas del río con triángulos diagonales a 45°
  bevelTerrainEdges(map, ['terrain-water-river']);

  // ── 4. Red de senderos sinuosos desde el Cráter → Árbol → 4 direcciones ───
  const [treeCenterX, treeCenterY] = uv(0, -1);
  const [bridgeX, bridgeY] = uv(8, 16);

  // Sendero Noroeste: salida del cráter serpenteando hacia el Gran Árbol-Refugio
  paintOrganicTrail(
    map,
    [
      [craterX + Math.round(craterRadius), craterY + 1],
      uv(-13, -10),
      uv(-15, -5),
      uv(-9, -2),
      uv(-4, 2),
      [treeCenterX, treeCenterY + 3],
    ],
    1.25
  );

  // Claro acogedor de tierra alrededor de las raíces del Gran Árbol-Refugio
  paintTerrainBrush(map, treeCenterX, treeCenterY + 2, 'terrain-dirt-path', 5);
  paintTerrainBrush(map, treeCenterX - 2, treeCenterY + 3, 'terrain-dirt-path', 3);
  paintTerrainBrush(map, treeCenterX + 2, treeCenterY + 3, 'terrain-dirt-path', 3);

  // Sendero Sureste hacia el Puente Roto sobre el río
  paintOrganicTrail(
    map,
    [
      [treeCenterX + 1, treeCenterY + 3],
      uv(4, 7),
      uv(6, 11),
      [bridgeX - 1, bridgeY - 2],
    ],
    1.25
  );

  // Sendero Noreste hacia el bosquecillo de recursos
  paintOrganicTrail(
    map,
    [
      [treeCenterX + 2, treeCenterY],
      uv(8, -5),
      uv(14, -9),
      uv(18, -15),
    ],
    1.15
  );

  // Sendero Suroeste cruzando la pradera fértil
  paintOrganicTrail(
    map,
    [
      [treeCenterX - 2, treeCenterY + 3],
      uv(-7, 8),
      uv(-14, 13),
      uv(-21, 18),
    ],
    1.15
  );

  // Sendero de promesa en la orilla opuesta del río (desde el puente roto hacia la cabaña y el borde SE)
  paintOrganicTrail(
    map,
    [
      uv(11, 20),
      uv(17, 23),
      uv(23, 22),
      uv(28, 25),
    ],
    1.2
  );

  // ── 5. Corazón del Valle: Gran Árbol-Refugio + Fogata + Cofre + Huerta ────
  const treeBaseX = Math.round(treeCenterX - 2);
  const treeBaseY = Math.round(treeCenterY - 2);
  // Garantizamos terreno plano nivel 0 bajo el Árbol-Refugio
  for (let dy = -1; dy <= 5; dy += 1) {
    for (let dx = -1; dx <= 6; dx += 1) {
      if (isTileInsideMapShape(map, treeBaseX + dx, treeBaseY + dy)) {
        setElevationTile(map, treeBaseX + dx, treeBaseY + dy, 0);
      }
    }
  }
  tryPlaceAsset(map, 'struct-tree-refuge-abandoned', treeBaseX, treeBaseY, 0);

  // Fogata animada al suroeste del tronco (como en mapa-inicial-completo.jpg)
  const [fireX, fireY] = uv(-6.5, 4.5);
  tryPlaceAsset(map, 'prop-campfire', fireX, fireY, 0);

  // Cofre de madera con musgo (12×8) junto a las raíces del árbol
  const [chestX, chestY] = uv(-6.0, 1.0);
  tryPlaceAsset(map, 'struct-chest-wood-mossy', chestX, chestY, 0);

  // Tocón con hacha clavada al sureste junto al camino al puente
  const [axeStumpX, axeStumpY] = uv(2.5, 8.5);
  tryPlaceAsset(map, 'res-stump-axe', axeStumpX, axeStumpY, 0);

  // Huerta inicial ordenada (4×4 parcelas de Tierra Arada con brotes) al este del árbol
  const [farmOriginX, farmOriginY] = uv(8.5, 1.5);
  for (let dy = 0; dy < 4; dy += 1) {
    for (let dx = 0; dx < 4; dx += 1) {
      const fx = farmOriginX + dx;
      const fy = farmOriginY + dy;
      if (!isTileInsideMapShape(map, fx, fy)) continue;
      if (getTerrainAt(map, fx, fy) === 'terrain-water-river') continue;
      setElevationTile(map, fx, fy, 0);
      tryPlaceAsset(map, 'terrain-soil-tilled', fx, fy, 0);
      if ((dx + dy) % 2 === 0 || dy < 2) {
        tryPlaceAsset(map, 'farm-sprouts', fx, fy, 0);
      }
    }
  }

  // Pequeño tocón al sur de la huerta + cercas rústicas cerca del camino SW
  const [stumpFarmX, stumpFarmY] = uv(7.5, 5.5);
  tryPlaceAsset(map, 'res-stump', stumpFarmX, stumpFarmY, 0);

  const [fenceSwX, fenceSwY] = uv(-16, 15);
  tryPlaceAsset(map, 'struct-fence-wood', fenceSwX, fenceSwY, 0);
  tryPlaceAsset(map, 'struct-fence-broken', fenceSwX + 1, fenceSwY, 0);

  // Piedras de cráter estelar en el borde del cráter Noroeste
  tryPlaceAsset(map, 'res-meteor-pebbles', craterX - 3, craterY - 2, 0);
  tryPlaceAsset(map, 'res-meteor-pebbles', craterX + 2, craterY - 3, 0);
  tryPlaceAsset(map, 'res-rock-mossy', craterX - 4, craterY + 1, 0);

  // ── 6. Río: Puente Roto, Muelle Viejo y Orilla Opuesta (Cabaña + Farol) ───
  // Limpiamos espacio exacto y colocamos Puente Roto cruzando el río
  const brokenBridgeX = bridgeX - 1;
  const brokenBridgeY = bridgeY - 1;
  tryPlaceAsset(map, 'bridge-wood-broken', brokenBridgeX, brokenBridgeY, 45);

  // Pequeño muelle de pesca viejo junto al río
  const [dockX, dockY] = uv(14, 15.5);
  tryPlaceAsset(map, 'dock-fishing', dockX, dockY, 270);

  // Orilla opuesta (promesa visual): cabaña abandonada + farol cálido + cerquita
  const [farCabinX, farCabinY] = uv(19, 21);
  for (let dy = 0; dy < 3; dy += 1) {
    for (let dx = 0; dx < 4; dx += 1) {
      if (isTileInsideMapShape(map, farCabinX + dx, farCabinY + dy)) {
        setElevationTile(map, farCabinX + dx, farCabinY + dy, 0);
        if (getTerrainAt(map, farCabinX + dx, farCabinY + dy) === 'terrain-water-river') {
          paintTerrainTile(map, farCabinX + dx, farCabinY + dy, 'terrain-grass-warm');
        }
      }
    }
  }
  tryPlaceAsset(map, 'struct-cabin-ruined', farCabinX, farCabinY, 0);

  const [lanternX, lanternY] = uv(15.5, 21.5);
  tryPlaceAsset(map, 'prop-lantern-post', lanternX, lanternY, 0);
  tryPlaceAsset(map, 'struct-fence-wood', farCabinX + 3, farCabinY + 3, 0);
  tryPlaceAsset(map, 'res-crate-wood', farCabinX - 1, farCabinY + 1, 0);

  // Estacas de expansión en la pradera fértil suroeste
  const [stakeX, stakeY] = uv(-14, 4);
  tryPlaceAsset(map, 'struct-plot-stake', stakeX, stakeY, 0);
  tryPlaceAsset(map, 'struct-plot-stake', stakeX + 6, stakeY + 5, 0);

  // ── 7. Juncos, nenúfares y rocas junto al río ──────────────────────────────
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      if (!isTileInsideMapShape(map, x, y)) continue;
      if (getTerrainAt(map, x, y) !== 'terrain-water-river') continue;
      if (Math.hypot(x - bridgeX, y - bridgeY) < 4.5) continue;
      const roll = rand();
      if (roll < 0.03) {
        tryPlaceAsset(map, 'plant-lilypad', x, y, 0);
      } else if (roll < 0.055) {
        tryPlaceAsset(map, 'plant-reeds', x, y, 0);
      }
    }
  }

  // ── 8. Bosque perimetral hexagonal, cumbres de riscos y recursos naturales ─
  const treeIds = [
    'tree-pine-deep',
    'tree-pine-sunlit',
    'tree-oak-meadow',
    'tree-oak-autumn',
  ] as const;

  const isReservedClearing = (x: number, y: number): boolean => {
    // Cráter + rampa + spawn
    if (Math.hypot(x - craterX, y - craterY) < craterRadius + 2.2) return true;
    // Claro central del Gran Árbol-Refugio + fogata + cofre + huerta
    if (Math.hypot(x - treeCenterX, y - treeCenterY) < 10.5 * scale) return true;
    // Pradera fértil oeste-suroeste (zona despejada para expansión del jugador)
    const { u, v } = worldToScreenUV(cx, cy, x, y);
    const su = u / scale;
    const sv = v / scale;
    if (su > -21 && su < -4 && sv > 0 && sv < 14) return true;
    // Zona del puente roto y cabaña opuesta
    if (Math.hypot(x - bridgeX, y - bridgeY) < 5.2) return true;
    if (Math.hypot(x - farCabinX - 1.5, y - farCabinY - 1) < 4.8) return true;
    return false;
  };

  for (let y = 2; y < height - 3; y += 2) {
    for (let x = 2; x < width - 3; x += 2) {
      if (!isTileInsideMapShape(map, x, y) || !isTileInsideMapShape(map, x + 1, y + 1)) continue;
      const terrain = getTerrainAt(map, x, y);
      if (terrain !== 'terrain-grass-warm' && terrain !== 'terrain-grass-flowers') continue;
      if (isReservedClearing(x, y)) continue;

      const elev = getElevationAt(map, x, y);
      // Aseguramos que un árbol 2×2 no cruce un borde de risco (todos sus 4 tiles en mismo nivel)
      if (
        getElevationAt(map, x + 1, y) !== elev ||
        getElevationAt(map, x, y + 1) !== elev ||
        getElevationAt(map, x + 1, y + 1) !== elev
      ) {
        continue;
      }

      // Mayor densidad de bosque en los bordes del hexágono, alrededores del cráter y sobre los riscos
      const nearHexBorder =
        !isTileInsideMapShape(map, x - 4, y) ||
        !isTileInsideMapShape(map, x + 5, y) ||
        !isTileInsideMapShape(map, x, y - 4) ||
        !isTileInsideMapShape(map, x, y + 5);
      const nearCraterForest = Math.hypot(x - craterX, y - craterY) < craterRadius + 9;

      const chance = nearHexBorder ? 0.56 : elev > 0 ? 0.36 : nearCraterForest ? 0.34 : 0.14;
      if (rand() < chance) {
        const treeId = treeIds[Math.floor(rand() * treeIds.length)];
        tryPlaceAsset(map, treeId, x, y, 0);
      }
    }
  }

  // ── 9. Arbustos rediseñados, flores silvestres, rocas y troncos caídos ─────
  const bushIds = ['plant-bush-lush', 'plant-bush-flowers', 'plant-bush-berries'] as const;
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      if (!isTileInsideMapShape(map, x, y)) continue;
      const terrain = getTerrainAt(map, x, y);
      if (terrain !== 'terrain-grass-warm' && terrain !== 'terrain-grass-flowers') continue;
      if (Math.hypot(x - craterX, y - craterY) < craterRadius + 1) continue;
      if (Math.hypot(x - treeCenterX, y - treeCenterY) < 6) continue;

      const elev = getElevationAt(map, x, y);
      const roll = rand();
      if (roll < 0.022) {
        tryPlaceAsset(map, bushIds[Math.floor(rand() * bushIds.length)], x, y, 0);
      } else if (roll < 0.036) {
        tryPlaceAsset(map, 'plant-wildflowers', x, y, 0);
      } else if (roll < 0.047) {
        tryPlaceAsset(map, 'res-rock-mossy', x, y, 0);
      } else if (roll < 0.052 && elev === 0 && getElevationAt(map, x + 1, y) === 0) {
        tryPlaceAsset(map, 'res-log-mossy', x, y, 0);
      } else if (roll < 0.056) {
        tryPlaceAsset(map, 'res-stump', x, y, 0);
      }
    }
  }

  return map;
}
