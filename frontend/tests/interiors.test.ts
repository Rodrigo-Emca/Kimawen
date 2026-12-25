import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getAssetById } from '../src/assets/library/catalog';
import {
  countAvailablePlacementCells,
  findNearbyInteriorPortal,
  findTriggeredInteriorPortal,
  getInteriorMapById,
  isOnLadderInInterior,
  isPointWalkableInInterior,
  placementCellToScenePoint,
  resolveInteriorMovement,
  scenePointToPlacementCell,
  TREE_HOUSE_INTERIOR_MAP,
  TREE_REFUGE_CANOPY_MAP,
  validateInteriorObjectPlacement,
} from '../src/core/interiors';
import { buildObjectInteractionMenu } from '../src/core/world';
import { computeLadderSwayX } from '../src/scenes/interiors/tree-canopy-renderer';

describe('Mapas interiores del Gran Árbol-Refugio y Casa (#029)', () => {
  it('mantiene todos los sprites de capas exportados en public/assets/interiors/', () => {
    const publicDir = path.resolve(__dirname, '..', 'public');
    for (const map of [TREE_REFUGE_CANOPY_MAP, TREE_HOUSE_INTERIOR_MAP]) {
      for (const layer of map.layers) {
        const mainPath = path.join(publicDir, layer.imageUrl.replace(/^\.\//, ''));
        expect(fs.existsSync(mainPath), `Falta asset: ${layer.imageUrl}`).toBe(true);
        if (layer.repairedImageUrl) {
          const repPath = path.join(publicDir, layer.repairedImageUrl.replace(/^\.\//, ''));
          expect(fs.existsSync(repPath), `Falta asset reparado: ${layer.repairedImageUrl}`).toBe(true);
        }
      }
    }
  });

  it('restringe el movimiento en Copas del Árbol a plataformas, escalera, puente y porche y bloquea el zoom', () => {
    const map = getInteriorMapById('arbol-refugio-copas');

    // Zoom fijo al máximo sin acercar ni alejar
    expect(map.lockZoom).toBe(true);
    expect(map.minZoom).toBe(map.defaultZoom);
    expect(map.maxZoom).toBe(map.defaultZoom);
    expect(map.proceduralCanopyStructures).toBe(true);

    // Spawns deben caer dentro de regiones caminables
    expect(isPointWalkableInInterior(map, map.spawns['from-valley'].x, map.spawns['from-valley'].y)).toBe(true);
    expect(isPointWalkableInInterior(map, map.spawns['from-house'].x, map.spawns['from-house'].y)).toBe(true);

    // Puntos sobre la escalera angulada (entre plataforma inferior y superior) son escalables y se balancean
    expect(isPointWalkableInInterior(map, 380, 620)).toBe(true);
    expect(isOnLadderInInterior(map, 380, 620)).toBe(true);
    const swayIdle = computeLadderSwayX(620, 0.5, false, false);
    const swayClimb = computeLadderSwayX(620, 0.25, true, true);
    expect(Math.abs(swayClimb)).toBeGreaterThan(Math.abs(swayIdle));

    // Puntos sobre el puente colgante y sobre el porche completo de la casa son caminables
    expect(isPointWalkableInInterior(map, 700, 772)).toBe(true);
    expect(isPointWalkableInInterior(map, 900, 780)).toBe(true);

    // El vacío exterior fuera de las plataformas/ramas está bloqueado
    expect(isPointWalkableInInterior(map, 120, 200)).toBe(false);
    expect(isPointWalkableInInterior(map, 1260, 1050)).toBe(false);

    // Desplazarse hacia el vacío desde la plataforma inferior ampliada queda contenido dentro del polígono
    expect(isPointWalkableInInterior(map, 325, 808)).toBe(true);
    const res = resolveInteriorMovement(map, 458, 794, -360, 0);
    expect(isPointWalkableInInterior(map, res.x, res.y)).toBe(true);
    expect(res.x).toBeGreaterThanOrEqual(275);

    // Recorrido continuo real: subir desde la plataforma inferior por la escalera y caminar dentro de la plataforma superior
    let cur = { x: 379, y: 780 };
    for (let step = 0; step < 32; step += 1) {
      const next = resolveInteriorMovement(map, cur.x, cur.y, 0, -10);
      cur = { x: next.x, y: next.y };
    }
    expect(cur.y).toBeLessThan(475);
    expect(isOnLadderInInterior(map, cur.x, cur.y)).toBe(false);
    // Ya arriba, debe poder caminar libremente hacia el centro y la derecha de la plataforma superior
    const walkUpper = resolveInteriorMovement(map, cur.x, cur.y, 110, 0);
    expect(walkUpper.x).toBeGreaterThan(455);
    expect(isPointWalkableInInterior(map, walkUpper.x, walkUpper.y)).toBe(true);

    // Portales accesibles para bajar al valle y entrar a la casa con mensajes de confirmación
    const valleyPortal = findTriggeredInteriorPortal(map, 576, 746);
    expect(valleyPortal?.targetLocation).toBe('valley');
    expect(valleyPortal?.confirmMessage).toContain('Claro del Valle');

    const housePortal = findNearbyInteriorPortal(map, 938, 752);
    expect(housePortal?.targetLocation).toBe('arbol-refugio-casa-interior');
    expect(housePortal?.confirmMessage).toContain('Casa en el Árbol');
  });

  it('valida los límites de colocación de objetos en plataforma inferior, superior (sin telescopio) y casa interior', () => {
    const lowerZone = TREE_REFUGE_CANOPY_MAP.placementZones.find((z) => z.id === 'lower-platform')!;
    const upperZone = TREE_REFUGE_CANOPY_MAP.placementZones.find((z) => z.id === 'upper-platform')!;
    const houseZone = TREE_HOUSE_INTERIOR_MAP.placementZones.find((z) => z.id === 'house-interior')!;

    expect(lowerZone).toBeDefined();
    expect(upperZone).toBeDefined();
    expect(houseZone).toBeDefined();

    // Todas las zonas tienen celdas libres y celdas reservadas para accesos (superior sin telescopio: >=13 celdas libres)
    expect(countAvailablePlacementCells(lowerZone)).toBeGreaterThanOrEqual(12);
    expect(countAvailablePlacementCells(upperZone)).toBeGreaterThanOrEqual(13);
    expect(countAvailablePlacementCells(houseZone)).toBeGreaterThanOrEqual(40);
    // La esquina donde antes estaba el telescopio ahora es 100 % colocable
    expect(validateInteriorObjectPlacement(upperZone, 3, 0, 1, 1).valid).toBe(true);

    // Conversión bidireccional escena <-> celda en grillas isométricas y rectangulares
    for (const zone of [lowerZone, upperZone, houseZone]) {
      const center = placementCellToScenePoint(zone, 1, 1);
      const back = scenePointToPlacementCell(zone, center.x, center.y);
      expect(back).toEqual({ col: 1, row: 1 });
    }

    // Bloquea colocación en accesos reservados (ej. umbral de la puerta de la casa) y fuera de límites
    expect(validateInteriorObjectPlacement(houseZone, 4, 4, 1, 1).valid).toBe(false);
    expect(validateInteriorObjectPlacement(houseZone, 4, 4, 1, 1).reason).toBe('reserved-access');
    expect(validateInteriorObjectPlacement(houseZone, 9, 0, 2, 1).reason).toBe('out-of-bounds');
    expect(validateInteriorObjectPlacement(houseZone, 1, 1, 2, 1).valid).toBe(true);

    // Bloquea solapamiento con objetos ya colocados
    const occupied = new Set(['2,1']);
    expect(validateInteriorObjectPlacement(houseZone, 1, 1, 2, 1, occupied).reason).toBe('occupied');
  });

  it('restringe el movimiento del interior de la casa a sus paredes y ofrece salida por la puerta centrada', () => {
    const room = getInteriorMapById('arbol-refugio-casa-interior');
    expect(isPointWalkableInInterior(room, room.spawns['from-porch'].x, room.spawns['from-porch'].y)).toBe(true);
    expect(isPointWalkableInInterior(room, 672, 180)).toBe(false); // Pared trasera
    expect(isPointWalkableInInterior(room, 180, 480)).toBe(false); // Pared izquierda
    expect(isPointWalkableInInterior(room, 1180, 480)).toBe(false); // Pared derecha

    const exitPortal = findTriggeredInteriorPortal(room, 672, 646);
    expect(exitPortal?.targetLocation).toBe('arbol-refugio-copas');
    expect(exitPortal?.targetSpawnKey).toBe('from-house');
  });

  it('agrega la acción primaria «Entrar al árbol» en el menú contextual del Gran Árbol-Refugio', () => {
    const treeAsset = getAssetById('struct-tree-refuge-abandoned')!;
    const menu = buildObjectInteractionMenu(treeAsset, {
      uid: 'tree-1',
      assetId: treeAsset.id,
      x: 35,
      y: 39,
      rotation: 0,
      footprint: treeAsset.footprint,
    });
    const enterAction = menu.actions.find((a) => a.kind === 'enter-interior');
    expect(enterAction).toBeDefined();
    expect(enterAction?.label).toBe('Entrar al árbol');
    expect(enterAction?.payload).toBe('arbol-refugio-copas');
  });
});
