import { getAssetById } from '../../assets/library';
import { createMapDocument, getTerrainAt } from './map-factory';
import {
  paintTerrainBrush,
  paintTerrainTile,
  paintTerrainTriangle,
  placeObject,
} from './map-operations';
import { DEFAULT_MAP_SIZE, type MapDocument, type ObjectRotation } from './types';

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
): void {
  const asset = getAssetById(assetId);
  if (!asset) return;
  placeObject(map, {
    assetId: asset.id,
    x,
    y,
    footprint: asset.footprint,
    rotation,
  });
}

/**
 * Suaviza automáticamente los escalones a 90° de un terreno (ej. agua o arena)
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
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return null;
    return snapshot[y * map.width + x];
  };

  for (let y = 1; y < map.height - 1; y += 1) {
    for (let x = 1; x < map.width - 1; x += 1) {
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
 * Traza un sendero limpio a 45° hacia el sudeste usando triángulos diagonales en los bordes.
 */
function paintDiagonalPathSE(
  map: MapDocument,
  startX: number,
  startY: number,
  steps: number,
  terrainId: string
): void {
  for (let i = 0; i < steps; i += 1) {
    const x = startX + i;
    const y = startY + i;
    paintTerrainTile(map, x, y, terrainId);
    paintTerrainTriangle(map, x + 1, y, 'sw', terrainId);
    paintTerrainTriangle(map, x, y + 1, 'ne', terrainId);
  }
}

/**
 * Genera una parcela inicial jugable de 80×80 con cabaña en mal estado, huerta,
 * estanque y arroyo suavizados con triángulos diagonales a 45°, sendero diagonal,
 * puente, muelles, cabaña alternativa a 45° del otro lado del arroyo y bosque.
 */
export function createStarterValleyMap(
  width = DEFAULT_MAP_SIZE,
  height = DEFAULT_MAP_SIZE
): MapDocument {
  const map = createMapDocument({
    id: 'kimawen-parcela-inicial',
    name: 'Parcela Inicial del Valle',
    width,
    height,
    baseTerrainId: 'terrain-grass-warm',
  });

  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const rand = createSeededRandom(202604);

  // 1. Pradera con flores silvestres orgánicas
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      const wave = Math.sin(x * 0.21) * Math.cos(y * 0.19);
      if (wave > 0.32 && rand() > 0.35) {
        paintTerrainTile(map, x, y, 'terrain-grass-flowers');
      }
    }
  }

  // 2. Arroyo serpenteante en el sector este con orillas de arena
  for (let y = 0; y < height; y += 1) {
    const riverCenter = Math.round(cx + 18 + Math.sin(y * 0.11) * 3);
    for (let dx = -3; dx <= 3; dx += 1) {
      const rx = riverCenter + dx;
      if (Math.abs(dx) <= 1) {
        paintTerrainTile(map, rx, y, 'terrain-water-river');
      } else if (Math.abs(dx) === 2) {
        paintTerrainTile(map, rx, y, 'terrain-shore-sand');
      }
    }
  }

  // 3. Estanque tranquilo al sudeste del claro
  const pondX = cx + 9;
  const pondY = cy + 10;
  for (let y = pondY - 6; y <= pondY + 6; y += 1) {
    for (let x = pondX - 7; x <= pondX + 7; x += 1) {
      const norm = ((x - pondX) / 5.4) ** 2 + ((y - pondY) / 4.2) ** 2;
      if (norm <= 1.0) {
        paintTerrainTile(map, x, y, 'terrain-water-pond');
      } else if (norm <= 1.38) {
        paintTerrainTile(map, x, y, 'terrain-shore-sand');
      }
    }
  }

  // 4. Camino principal de tierra, patio empedrado y sendero diagonal hacia el estanque
  for (let y = cy + 1; y < height - 4; y += 1) {
    const sway = Math.round(Math.sin(y * 0.15) * 1.1);
    paintTerrainBrush(map, cx + sway, y, 'terrain-dirt-path', 1);
    paintTerrainTile(map, cx + sway + 1, y, 'terrain-dirt-path');
  }
  for (let x = cx - 12; x <= cx + 24; x += 1) {
    const terrain = getTerrainAt(map, x, cy + 2);
    if (terrain !== 'terrain-water-river') {
      paintTerrainTile(map, x, cy + 2, 'terrain-dirt-path');
      paintTerrainTile(map, x, cy + 3, 'terrain-dirt-path');
    }
  }
  for (let y = cy - 2; y <= cy + 1; y += 1) {
    for (let x = cx - 2; x <= cx + 3; x += 1) {
      paintTerrainTile(map, x, y, 'terrain-stone-cobble');
    }
  }
  // Sendero diagonal a 45° conectando el patio con el muelle del estanque
  paintDiagonalPathSE(map, cx + 2, cy + 3, 4, 'terrain-dirt-path');

  // 5. Huerta inicial arada al oeste de la cabaña (objetos de parcela cultivable sobre pasto cálido)
  for (let y = cy - 5; y <= cy - 1; y += 1) {
    for (let x = cx - 12; x <= cx - 5; x += 1) {
      tryPlaceAsset(map, 'terrain-soil-tilled', x, y, 0);
    }
  }

  // 6. Suavizado diagonal a 45° para orillas de arena y curvas de estanque/arroyo
  bevelTerrainEdges(map, ['terrain-shore-sand'], ['terrain-grass-warm', 'terrain-grass-flowers']);
  bevelTerrainEdges(
    map,
    ['terrain-water-pond', 'terrain-water-river'],
    ['terrain-shore-sand', 'terrain-grass-warm', 'terrain-grass-flowers']
  );

  // 7. Estructuras clave del claro inicial (con orientación 3D real, incluyendo 45°)
  tryPlaceAsset(map, 'struct-cabin-ruined', cx - 2, cy - 5, 0);
  tryPlaceAsset(map, 'struct-chest-wood-mossy', cx + 2, cy - 2, 0);
  tryPlaceAsset(map, 'res-crate-wood', cx + 3, cy - 4, 0);
  tryPlaceAsset(map, 'res-crate-wood', cx + 3, cy - 3, 45);
  tryPlaceAsset(map, 'res-log-mossy', cx + 5, cy - 1, 0);
  tryPlaceAsset(map, 'res-stump', cx + 6, cy - 4, 0);
  tryPlaceAsset(map, 'res-rock-mossy', cx - 4, cy - 6, 0);
  tryPlaceAsset(map, 'plant-bush-flowers', cx - 3, cy - 2, 0);
  tryPlaceAsset(map, 'plant-bush-berries', cx + 4, cy - 2, 0);
  tryPlaceAsset(map, 'plant-bush-lush', cx - 3, cy - 5, 0);
  tryPlaceAsset(map, 'plant-wildflowers', cx + 4, cy + 1, 0);
  tryPlaceAsset(map, 'plant-wildflowers', cx - 3, cy + 1, 0);

  // Muelle de pesca adentrándose hacia el estanque
  tryPlaceAsset(map, 'dock-fishing', pondX - 5, pondY - 3, 270);

  // Puente sobre el arroyo en y = cy + 2 (cruzando Este-Oeste)
  const bridgeCenterX = Math.round(cx + 18 + Math.sin((cy + 2) * 0.11) * 3);
  tryPlaceAsset(map, 'bridge-wood', bridgeCenterX - 1, cy + 2, 0);

  // Cabaña alternativa rotada a 45° en el claro este tras cruzar el puente
  tryPlaceAsset(map, 'struct-cabin-ruined-alt', bridgeCenterX + 4, cy - 3, 45);
  tryPlaceAsset(map, 'struct-fence-wood', bridgeCenterX + 3, cy + 1, 45);
  tryPlaceAsset(map, 'struct-fence-wood', bridgeCenterX + 4, cy + 2, 45);

  // Muelle de carga comercial paralelo a la orilla oeste del arroyo
  const tradeRiverX = Math.round(cx + 18 + Math.sin((cy + 12) * 0.11) * 3);
  tryPlaceAsset(map, 'dock-trade', tradeRiverX - 3, cy + 11, 270);
  tryPlaceAsset(map, 'res-crate-wood', tradeRiverX - 5, cy + 11, 0);
  tryPlaceAsset(map, 'res-crate-wood', tradeRiverX - 5, cy + 12, 45);

  // Cercas orientadas en horizontal (0°) y vertical (90°) + brotes de huerta
  for (let x = cx - 13; x <= cx - 4; x += 1) {
    tryPlaceAsset(map, x === cx - 9 ? 'struct-fence-broken' : 'struct-fence-wood', x, cy - 6, 0);
  }
  for (let y = cy - 5; y <= cy - 1; y += 1) {
    tryPlaceAsset(map, y === cy - 3 ? 'struct-fence-broken' : 'struct-fence-wood', cx - 13, y, 90);
  }
  for (let y = cy - 4; y <= cy - 2; y += 1) {
    for (let x = cx - 11; x <= cx - 6; x += 2) {
      tryPlaceAsset(map, 'farm-sprouts', x, y);
    }
  }

  // Estacas delimitando futura zona de expansión (taller / almacén)
  tryPlaceAsset(map, 'struct-plot-stake', cx - 14, cy + 6);
  tryPlaceAsset(map, 'struct-plot-stake', cx - 5, cy + 6);
  tryPlaceAsset(map, 'struct-plot-stake', cx - 14, cy + 14);
  tryPlaceAsset(map, 'struct-plot-stake', cx - 5, cy + 14);

  // Nenúfares y juncos en el estanque
  tryPlaceAsset(map, 'plant-lilypad', pondX + 1, pondY - 1);
  tryPlaceAsset(map, 'plant-lilypad', pondX - 1, pondY + 1);
  tryPlaceAsset(map, 'plant-lilypad', pondX + 2, pondY + 1);
  tryPlaceAsset(map, 'plant-reeds', pondX + 5, pondY - 2);
  tryPlaceAsset(map, 'plant-reeds', pondX + 4, pondY + 3);
  tryPlaceAsset(map, 'plant-reeds', pondX - 5, pondY + 2);

  // 8. Recursos y bosque natural alrededor del claro (dejando el centro respirable)
  const treeIds = ['tree-pine-deep', 'tree-pine-sunlit', 'tree-oak-meadow', 'tree-oak-autumn'];
  const bushIds = ['plant-bush-lush', 'plant-bush-flowers', 'plant-bush-berries'];

  for (let y = 3; y < height - 4; y += 2) {
    for (let x = 3; x < width - 4; x += 2) {
      const distFromCenter = Math.hypot(x - cx, y - cy);
      if (distFromCenter < 15) continue;

      const distFromEastCabin = Math.hypot(x - (bridgeCenterX + 6), y - (cy - 1));
      if (distFromEastCabin < 6) continue;

      const terrain = getTerrainAt(map, x, y);
      if (terrain !== 'terrain-grass-warm' && terrain !== 'terrain-grass-flowers') continue;

      const roll = rand();
      const density = distFromCenter > 28 ? 0.34 : 0.14;

      if (roll < density) {
        const treeId = treeIds[Math.floor(rand() * treeIds.length)];
        tryPlaceAsset(map, treeId, x, y);
      } else if (roll < density + 0.08) {
        const bushId = bushIds[Math.floor(rand() * bushIds.length)];
        tryPlaceAsset(map, bushId, x, y);
      } else if (roll < density + 0.11) {
        tryPlaceAsset(map, 'res-rock-mossy', x, y);
      } else if (roll < density + 0.128) {
        tryPlaceAsset(map, 'res-log-mossy', x, y);
      } else if (roll < density + 0.145) {
        tryPlaceAsset(map, 'res-stump', x, y);
      } else if (roll < density + 0.18) {
        tryPlaceAsset(map, 'plant-wildflowers', x, y);
      }
    }
  }

  return map;
}
