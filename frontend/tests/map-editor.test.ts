import { describe, expect, it } from 'vitest';
import {
  cloneMapDocument,
  createMapDocument,
  findObjectAt,
  floodFillTerrain,
  getDiagonalTileAt,
  getTerrainAt,
  HistoryStack,
  paintTerrainBrush,
  paintTerrainTile,
  paintTerrainTriangle,
  parseMapDocument,
  placeObject,
  removeObjectAt,
  serializeMapDocument,
} from '../src/core/map-editor';

describe('core/map-editor (Fase 1 · T-008)', () => {
  it('crea un mapa 80x80 con terreno base y rechaza dimensiones fuera de rango', () => {
    const map = createMapDocument({
      name: 'Parcela Inicial',
      width: 80,
      height: 80,
      baseTerrainId: 'terrain-grass-warm',
    });

    expect(map.width).toBe(80);
    expect(map.height).toBe(80);
    expect(map.terrainCells).toHaveLength(6400);
    expect(getTerrainAt(map, 0, 0)).toBe('terrain-grass-warm');
    expect(getTerrainAt(map, 79, 79)).toBe('terrain-grass-warm');
    expect(getTerrainAt(map, 80, 0)).toBeNull();

    expect(() =>
      createMapDocument({
        name: 'Muy chico',
        width: 8,
        height: 8,
        baseTerrainId: 'terrain-grass-warm',
      })
    ).toThrow();
  });

  it('pinta tiles individuales, brochas 3x3 y rellena zonas acotadas con floodFill', () => {
    const map = createMapDocument({
      name: 'Prueba Terreno',
      width: 16,
      height: 16,
      baseTerrainId: 'terrain-grass-warm',
    });

    expect(paintTerrainTile(map, 2, 2, 'terrain-dirt-path')).toBe(true);
    expect(paintTerrainTile(map, 2, 2, 'terrain-dirt-path')).toBe(false);
    expect(getTerrainAt(map, 2, 2)).toBe('terrain-dirt-path');

    // Brocha 3x3 en la esquina (0,0) solo afecta los 4 tiles dentro de límites
    const cornerChanged = paintTerrainBrush(map, 0, 0, 'terrain-water-pond', 3);
    expect(cornerChanged).toBe(4);
    expect(getTerrainAt(map, 1, 1)).toBe('terrain-water-pond');

    // Cercamos un rectángulo interior 3x3 con tierra para probar floodFill
    for (let x = 5; x <= 9; x += 1) {
      paintTerrainTile(map, x, 5, 'terrain-dirt-path');
      paintTerrainTile(map, x, 9, 'terrain-dirt-path');
    }
    for (let y = 5; y <= 9; y += 1) {
      paintTerrainTile(map, 5, y, 'terrain-dirt-path');
      paintTerrainTile(map, 9, y, 'terrain-dirt-path');
    }

    const filled = floodFillTerrain(map, 7, 7, 'terrain-soil-tilled');
    expect(filled).toBe(9);
    expect(getTerrainAt(map, 6, 6)).toBe('terrain-soil-tilled');
    expect(getTerrainAt(map, 8, 8)).toBe('terrain-soil-tilled');
    expect(getTerrainAt(map, 4, 4)).toBe('terrain-grass-warm');
  });

  it('coloca objetos multi-tile con rotación, bloquea solapamientos y permite borrarlos desde cualquier celda', () => {
    const map = createMapDocument({
      name: 'Prueba Props',
      width: 20,
      height: 20,
      baseTerrainId: 'terrain-grass-warm',
    });

    // Cabaña 4x3 rotada 90° ocupa 3x4 -> x: [4..6], y: [4..7]
    const cabin = placeObject(map, {
      assetId: 'prop-cabin-ruined',
      x: 4,
      y: 4,
      footprint: { width: 4, height: 3 },
      rotation: 90,
    });

    expect(cabin).not.toBeNull();
    expect(findObjectAt(map, 6, 7)?.uid).toBe(cabin?.uid);
    expect(findObjectAt(map, 7, 7)).toBeNull();

    // Solapamiento rechazado
    const overlappingTree = placeObject(map, {
      assetId: 'prop-tree-pine',
      x: 5,
      y: 6,
      footprint: { width: 1, height: 1 },
    });
    expect(overlappingTree).toBeNull();

    // Fuera de bordes rechazado
    const outOfBoundsDock = placeObject(map, {
      assetId: 'prop-dock-fishing',
      x: 19,
      y: 19,
      footprint: { width: 2, height: 2 },
    });
    expect(outOfBoundsDock).toBeNull();

    // Borrar tocando una celda interior de su footprint
    const removed = removeObjectAt(map, 6, 7);
    expect(removed?.uid).toBe(cabin?.uid);
    expect(map.objects).toHaveLength(0);
  });

  it('gestiona historial Undo / Redo limpiando la rama futura al editar tras deshacer', () => {
    const initial = createMapDocument({
      name: 'Historial',
      width: 16,
      height: 16,
      baseTerrainId: 'terrain-grass-warm',
    });
    const history = new HistoryStack(initial, cloneMapDocument, 10);

    const step1 = history.current();
    paintTerrainTile(step1, 1, 1, 'terrain-dirt-path');
    history.push(step1);

    const step2 = history.current();
    paintTerrainTile(step2, 2, 2, 'terrain-water-pond');
    history.push(step2);

    expect(history.canUndo()).toBe(true);
    const undone = history.undo();
    expect(undone && getTerrainAt(undone, 2, 2)).toBe('terrain-grass-warm');
    expect(undone && getTerrainAt(undone, 1, 1)).toBe('terrain-dirt-path');
    expect(history.canRedo()).toBe(true);

    // Nueva edición tras undo descarta el redo previo
    const branch = history.current();
    paintTerrainTile(branch, 3, 3, 'terrain-soil-tilled');
    history.push(branch);

    expect(history.canRedo()).toBe(false);
    expect(getTerrainAt(history.current(), 3, 3)).toBe('terrain-soil-tilled');
  });

  it('serializa y valida un mapa 80x80 y rechaza archivos JSON corruptos o alterados', () => {
    const map = createMapDocument({
      name: 'Parcela Exportable',
      width: 80,
      height: 80,
      baseTerrainId: 'terrain-grass-warm',
    });
    paintTerrainBrush(map, 10, 10, 'terrain-dirt-path', 3);
    placeObject(map, {
      assetId: 'prop-tree-oak',
      x: 20,
      y: 15,
      footprint: { width: 2, height: 2 },
    });

    const json = serializeMapDocument(map);
    const parsed = parseMapDocument(json);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.map.name).toBe('Parcela Exportable');
      expect(parsed.map.width).toBe(80);
      expect(getTerrainAt(parsed.map, 10, 10)).toBe('terrain-dirt-path');
      expect(parsed.map.objects).toHaveLength(1);
    }

    const badJson = parseMapDocument('{ esto no es json');
    expect(badJson.ok).toBe(false);

    const wrongVersion = parseMapDocument(
      JSON.stringify({ ...map, formatVersion: 'legacy-v0' })
    );
    expect(wrongVersion.ok).toBe(false);

    const outOfBoundsObj = parseMapDocument(
      JSON.stringify({
        ...map,
        objects: [
          {
            uid: 'bad-1',
            assetId: 'prop-cabin-ruined',
            x: 79,
            y: 79,
            rotation: 0,
            footprint: { width: 4, height: 3 },
          },
        ],
      })
    );
    expect(outOfBoundsObj.ok).toBe(false);
  });

  it('pinta mitades triangulares diagonales, fusiona mitades opuestas y serializa giros a 45°', () => {
    const map = createMapDocument({
      name: 'Curvas y Diagonales',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });

    // Pintar esquina NW con agua crea una división diagonal
    expect(paintTerrainTriangle(map, 5, 5, 'nw', 'terrain-water-pond')).toBe(true);
    expect(getDiagonalTileAt(map, 5, 5)).toEqual({
      x: 5,
      y: 5,
      corner: 'nw',
      terrainId: 'terrain-water-pond',
    });

    // Pintar la esquina opuesta SE con el mismo terreno fusiona en un tile completo
    expect(paintTerrainTriangle(map, 5, 5, 'se', 'terrain-water-pond')).toBe(true);
    expect(getDiagonalTileAt(map, 5, 5)).toBeNull();
    expect(getTerrainAt(map, 5, 5)).toBe('terrain-water-pond');

    // Pintar camino diagonal + cabaña a 45° y validar ida y vuelta JSON
    expect(paintTerrainTriangle(map, 8, 8, 'sw', 'terrain-dirt-path')).toBe(true);
    const cabin = placeObject(map, {
      assetId: 'struct-cabin-ruined-alt',
      x: 10,
      y: 10,
      footprint: { width: 4, height: 3 },
      rotation: 45,
    });
    expect(cabin?.rotation).toBe(45);

    const parsed = parseMapDocument(serializeMapDocument(map));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(getDiagonalTileAt(parsed.map, 8, 8)?.corner).toBe('sw');
      expect(parsed.map.objects[0]?.rotation).toBe(45);
    }
  });
});
