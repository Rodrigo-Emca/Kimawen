import { describe, expect, it } from 'vitest';
import {
  createMapDocument,
  findObjectAt,
  getDiagonalTileAt,
  getTerrainAt,
} from '../src/core/map-editor';
import { MapEditorState } from '../src/ui/dev-editor/editor-state';

describe('MapEditorState (Fase 4 · T-011)', () => {
  it('cambia automáticamente de herramienta al elegir terrenos vs objetos y rota en pasos de 45°', () => {
    const map = createMapDocument({
      name: 'Prueba Estado',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });
    const state = new MapEditorState(map);

    expect(state.activeTool).toBe('move');
    expect(state.selectAsset('struct-cabin-ruined')).toBe(true);
    expect(state.activeTool).toBe('place');
    expect(state.selectedPropId).toBe('struct-cabin-ruined');

    expect(state.rotatePlacement(1)).toBe(45);
    expect(state.rotatePlacement(1)).toBe(90);
    expect(state.rotatePlacement(-2)).toBe(0);
    expect(state.rotatePlacement(-1)).toBe(315);

    expect(state.selectAsset('terrain-water-pond')).toBe(true);
    expect(state.activeTool).toBe('paint');
    expect(state.selectedTerrainId).toBe('terrain-water-pond');
  });

  it('pinta cuadrados y triángulos, coloca/borra objetos, usa cuentagotas y agrupa Undo/Redo por trazo', () => {
    const map = createMapDocument({
      name: 'Prueba Trazo',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });
    const state = new MapEditorState(map);

    // 1. Trazo triangular con brocha 1x1
    state.selectAsset('terrain-water-pond');
    const triOutcome = state.applyAt({ x: 4, y: 4, corner: 'nw' }, true, false);
    expect(triOutcome.terrainChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(getDiagonalTileAt(state.getMap(), 4, 4)?.corner).toBe('nw');

    // 2. Brocha 3x3 en un solo trazo
    state.setBrushSize(3);
    state.selectAsset('terrain-dirt-path');
    expect(state.applyAt({ x: 10, y: 10, corner: 'se' }, false, false).terrainChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(getTerrainAt(state.getMap(), 9, 9)).toBe('terrain-dirt-path');

    // 3. Colocar cabaña rotada 45°
    state.selectAsset('struct-cabin-ruined-alt');
    state.rotatePlacement(1); // 45°
    expect(state.canPlaceSelectedAt(12, 12)).toBe(true);
    expect(state.applyAt({ x: 12, y: 12, corner: 'nw' }, false, false).objectsChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(findObjectAt(state.getMap(), 13, 13)?.rotation).toBe(45);

    // 4. Cuentagotas sobre la cabaña copia recurso + ángulo 45°
    state.setTool('eyedropper');
    state.rotatePlacement(2); // cambiar ángulo temporalmente
    const pick = state.applyAt({ x: 13, y: 13, corner: 'nw' }, false, false);
    expect(pick.pickedAssetId).toBe('struct-cabin-ruined-alt');
    expect(state.activeTool).toBe('place');
    expect(state.placementRotation).toBe(45);

    // 5. Borrador sobre objeto solicita confirmación (y al arrastrar no borra por accidente)
    state.setTool('erase');
    const dragOverCabin = state.applyAt({ x: 13, y: 13, corner: 'nw' }, false, true);
    expect(dragOverCabin.pendingEraseObject).toBeUndefined();
    expect(findObjectAt(state.getMap(), 13, 13)).not.toBeNull();

    const clickCabin = state.applyAt({ x: 13, y: 13, corner: 'nw' }, false, false);
    expect(clickCabin.objectsChanged).toBe(false);
    expect(clickCabin.pendingEraseObject?.assetId).toBe('struct-cabin-ruined-alt');
    expect(findObjectAt(state.getMap(), 13, 13)).not.toBeNull();

    // Al confirmar en el modal, se elimina y Undo la restaura intacta
    expect(state.confirmEraseObjectByUid(clickCabin.pendingEraseObject!.uid)).toBe(true);
    expect(findObjectAt(state.getMap(), 13, 13)).toBeNull();

    expect(state.canUndo()).toBe(true);
    state.undo();
    expect(findObjectAt(state.getMap(), 13, 13)?.assetId).toBe('struct-cabin-ruined-alt');
    expect(state.canRedo()).toBe(true);
    state.redo();
    expect(findObjectAt(state.getMap(), 13, 13)).toBeNull();
  });

  it('mantiene cambios consecutivos tras commitStroke y permite levantar, rotar, mover y cancelar objetos (garra mecánica)', () => {
    const map = createMapDocument({
      name: 'Prueba Mover',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });
    const state = new MapEditorState(map);

    // Colocar 2 árboles consecutivos con commitStroke entre ambos
    state.selectAsset('tree-pine-deep');
    expect(state.applyAt({ x: 3, y: 3, corner: 'nw' }, false, false).objectsChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(state.applyAt({ x: 6, y: 3, corner: 'nw' }, false, false).objectsChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(state.getMap().objects).toHaveLength(2);

    // Colocar cabaña 3x3 en (10, 10)
    state.selectAsset('struct-cabin-ruined');
    expect(state.applyAt({ x: 10, y: 10, corner: 'nw' }, false, false).objectsChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    const originalCabin = findObjectAt(state.getMap(), 11, 11);
    expect(originalCabin).not.toBeNull();
    const cabinUid = originalCabin!.uid;

    // Herramienta Mover: clic en el centro (11,11) levanta la cabaña con grabOffset (1,1)
    state.setTool('move');
    const pickup = state.applyAt({ x: 11, y: 11, corner: 'nw' }, false, false);
    expect(pickup.pickedUpObject).toBe(true);
    expect(state.isCarryingObject()).toBe(true);
    expect(findObjectAt(state.getMap(), 11, 11)).toBeNull();
    expect(state.commitStroke()).toBe(false); // Levantar aún no crea entrada de historial

    // Rotar en el aire 45°
    expect(state.rotatePlacement(1)).toBe(45);
    expect(state.getActiveRotation()).toBe(45);

    // Intentar soltar encima del árbol en (3,3) falla y mantiene la cabaña suspendida
    expect(state.canDropCarriedAt(3, 3)).toBe(false);
    const blockedDrop = state.applyAt({ x: 3, y: 3, corner: 'nw' }, false, false);
    expect(blockedDrop.droppedObject).toBeUndefined();
    expect(state.isCarryingObject()).toBe(true);

    // Soltar en zona libre (16, 16) -> origen (15, 15) por grabOffset (1,1)
    expect(state.canDropCarriedAt(16, 16)).toBe(true);
    const drop = state.applyAt({ x: 16, y: 16, corner: 'nw' }, false, false);
    expect(drop.droppedObject).toBe(true);
    expect(state.isCarryingObject()).toBe(false);
    expect(state.commitStroke()).toBe(true);

    const movedCabin = findObjectAt(state.getMap(), 16, 16);
    expect(movedCabin?.uid).toBe(cabinUid);
    expect(movedCabin?.x).toBe(15);
    expect(movedCabin?.y).toBe(15);
    expect(movedCabin?.rotation).toBe(45);

    // Undo regresa la cabaña a (10,10) con rotación 0°
    state.undo();
    const restoredByUndo = findObjectAt(state.getMap(), 10, 10);
    expect(restoredByUndo?.uid).toBe(cabinUid);
    expect(restoredByUndo?.rotation).toBe(0);

    // Levantar de nuevo y cancelar cambiando de herramienta restaura intacto sin ensuciar historial
    expect(state.applyAt({ x: 10, y: 10, corner: 'nw' }, false, false).pickedUpObject).toBe(true);
    expect(state.isCarryingObject()).toBe(true);
    expect(state.setTool('paint')).toBe(true);
    expect(state.isCarryingObject()).toBe(false);
    expect(findObjectAt(state.getMap(), 10, 10)?.uid).toBe(cabinUid);
  });

  it('Colocar inicia sin objeto preseleccionado y ESC (cancelActiveAction) cancela selección/copia y vuelve a Seleccionar', () => {
    const map = createMapDocument({
      name: 'Prueba Colocar y ESC',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });
    const state = new MapEditorState(map);

    expect(state.selectedPropId).toBeNull();
    state.setTool('place');
    expect(state.selectedPropId).toBeNull();
    expect(state.canPlaceSelectedAt(5, 5)).toBe(false);
    expect(state.applyAt({ x: 5, y: 5, corner: 'nw' }, false, false).objectsChanged).toBe(false);

    // Elegir un objeto y luego cancelar con ESC
    expect(state.selectAsset('tree-pine-deep')).toBe(true);
    expect(state.activeTool).toBe('place');
    expect(state.selectedPropId).toBe('tree-pine-deep');

    const cancelled = state.cancelActiveAction();
    expect(cancelled).toEqual({ restoredCarried: false, changed: true });
    expect(state.activeTool).toBe('move');
    expect(state.selectedPropId).toBeNull();

    // Volver a tocar Colocar mantiene espera sin autoseleccionar
    state.setTool('place');
    expect(state.selectedPropId).toBeNull();
  });

  it('pinta rectángulos/cuadrados por arrastre, rellena dentro de Pintar y borra terrenos pintados restaurando el terreno base', () => {
    const map = createMapDocument({
      name: 'Prueba Rectangulo y Borrar Terreno',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });
    const state = new MapEditorState(map);

    // 1. Modo Rectángulo dentro de Pintar
    state.selectAsset('terrain-stone-cobble');
    state.setPaintMode('rect');
    expect(state.applyAt({ x: 4, y: 4, corner: 'nw' }, false, false).rectPreviewChanged).toBe(true);
    expect(state.applyAt({ x: 7, y: 6, corner: 'nw' }, false, true).rectPreviewChanged).toBe(true);
    expect(state.getActiveRectSelection()).toEqual({ x: 4, y: 4, width: 4, height: 3 });

    // Mientras arrastra aún no pintó el mapa
    expect(getTerrainAt(state.getMap(), 5, 5)).toBe('terrain-grass-warm');

    // Al soltar, pinta el rectángulo 4x3 en un único paso de historial
    expect(state.finishRectStroke()).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(getTerrainAt(state.getMap(), 4, 4)).toBe('terrain-stone-cobble');
    expect(getTerrainAt(state.getMap(), 7, 6)).toBe('terrain-stone-cobble');
    expect(getTerrainAt(state.getMap(), 8, 6)).toBe('terrain-grass-warm');

    // 2. Modo Rectángulo con Shift restringe a cuadrado perfecto
    state.applyAt({ x: 10, y: 10, corner: 'nw' }, false, false);
    state.applyAt({ x: 14, y: 11, corner: 'nw' }, false, true, true);
    expect(state.getActiveRectSelection()).toEqual({ x: 10, y: 10, width: 5, height: 5 });
    // Cancelar con ESC limpia el rectángulo sin pintar
    expect(state.cancelActiveAction().changed).toBe(true);
    expect(state.isDraggingRect()).toBe(false);
    expect(getTerrainAt(state.getMap(), 12, 12)).toBe('terrain-grass-warm');

    // 3. Borrar sobre terreno pintado (Empedrado) restaura el terreno base (Pasto cálido)
    state.setTool('erase');
    expect(state.canEraseAt(5, 5)).toBe(true);
    expect(state.canEraseAt(1, 1)).toBe(false); // Ya es terreno base sin objetos
    expect(state.applyAt({ x: 5, y: 5, corner: 'nw' }, false, false).terrainChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(getTerrainAt(state.getMap(), 5, 5)).toBe('terrain-grass-warm');
    expect(state.canEraseAt(5, 5)).toBe(false);

    // 4. Modo Rellenar dentro de Pintar rellena la zona contigua
    state.selectAsset('terrain-dirt-path');
    state.setPaintMode('fill');
    expect(state.applyAt({ x: 4, y: 4, corner: 'nw' }, false, false).terrainChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(getTerrainAt(state.getMap(), 4, 4)).toBe('terrain-dirt-path');
    expect(getTerrainAt(state.getMap(), 7, 6)).toBe('terrain-dirt-path');
  });

  it('soporta Shift+Clic acumulativo, Ctrl+Shift+Clic en conjunto de huerta (Tierra Arada + cultivos) y traslado grupal con orden y Undo', () => {
    const map = createMapDocument({
      name: 'Prueba Grupo',
      width: 30,
      height: 30,
      baseTerrainId: 'terrain-grass-warm',
    });
    const state = new MapEditorState(map);

    // Colocar una fila de 4 vallas horizontales en (4..7, 4)
    state.selectAsset('struct-fence-wood');
    for (let x = 4; x <= 7; x += 1) {
      expect(state.applyAt({ x, y: 4, corner: 'nw' }, false, false).objectsChanged).toBe(true);
      expect(state.commitStroke()).toBe(true);
    }

    // Seleccionar 2 vallas con Shift+Clic y soltar Shift para levantarlas
    state.setTool('move');
    expect(state.applyAt({ x: 4, y: 4, corner: 'nw' }, false, false, true, false).selectionChanged).toBe(true);
    expect(state.applyAt({ x: 5, y: 4, corner: 'nw' }, false, false, true, false).selectionChanged).toBe(true);
    expect(state.getSelectedObjects()).toHaveLength(2);
    expect(state.liftSelectedGroup()).toBe(true);
    expect(state.getCarriedItems()).toHaveLength(2);

    // Volver a mantener Shift y sumar una 3ra valla a las ya levantadas
    const addMore = state.applyAt({ x: 6, y: 4, corner: 'nw' }, false, false, true, false);
    expect(addMore.selectionChanged).toBe(true);
    expect(state.isCarryingObject()).toBe(false);
    expect(state.getSelectedObjects()).toHaveLength(3);
    expect(state.liftSelectedGroup()).toBe(true);
    expect(state.getCarriedItems()).toHaveLength(3);

    // Soltar el grupo de 3 vallas en y=12 respetando su orden horizontal (x contiguos)
    expect(state.canDropCarriedAt(12, 12)).toBe(true);
    expect(state.applyAt({ x: 12, y: 12, corner: 'nw' }, false, false).droppedObject).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(findObjectAt(state.getMap(), 11, 12)?.assetId).toBe('struct-fence-wood');
    expect(findObjectAt(state.getMap(), 12, 12)?.assetId).toBe('struct-fence-wood');
    expect(findObjectAt(state.getMap(), 13, 12)?.assetId).toBe('struct-fence-wood');

    // Undo regresa las 3 vallas juntas en un solo paso
    state.undo();
    expect(findObjectAt(state.getMap(), 4, 4)?.assetId).toBe('struct-fence-wood');
    expect(findObjectAt(state.getMap(), 5, 4)?.assetId).toBe('struct-fence-wood');
    expect(findObjectAt(state.getMap(), 6, 4)?.assetId).toBe('struct-fence-wood');
    expect(findObjectAt(state.getMap(), 12, 12)).toBeNull();

    // Crear un conjunto 2x2 de Tierra Arada (prop) + 1 brote encima
    state.selectAsset('terrain-soil-tilled');
    for (let y = 18; y <= 19; y += 1) {
      for (let x = 18; x <= 19; x += 1) {
        expect(state.applyAt({ x, y, corner: 'nw' }, false, false).objectsChanged).toBe(true);
        expect(state.commitStroke()).toBe(true);
      }
    }
    state.selectAsset('farm-sprouts');
    expect(state.canPlaceSelectedAt(18, 18)).toBe(true);
    expect(state.applyAt({ x: 18, y: 18, corner: 'nw' }, false, false).objectsChanged).toBe(true);
    expect(state.commitStroke()).toBe(true);

    // Ctrl+Shift+Clic sobre la huerta selecciona los 4 plots + el brote encima (5 objetos)
    state.setTool('move');
    expect(state.applyAt({ x: 18, y: 18, corner: 'nw' }, false, false, true, true).selectionChanged).toBe(true);
    expect(state.getSelectedObjects()).toHaveLength(5);
    expect(state.liftSelectedGroup()).toBe(true);
    expect(state.getCarriedItems()).toHaveLength(5);

    // Mover toda la huerta con su brote a (24, 24)
    expect(state.canDropCarriedAt(24, 24)).toBe(true);
    expect(state.applyAt({ x: 24, y: 24, corner: 'nw' }, false, false).droppedObject).toBe(true);
    expect(state.commitStroke()).toBe(true);
    expect(findObjectAt(state.getMap(), 18, 18)).toBeNull();
    expect(findObjectAt(state.getMap(), 24, 24)?.assetId).toBe('farm-sprouts');
    expect(findObjectAt(state.getMap(), 25, 25)?.assetId).toBe('terrain-soil-tilled');
  });
});
