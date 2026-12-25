import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getAssetById } from '../src/assets/library';
import {
  addItemToBag,
  countItemInBag,
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  getBagItemsByPocket,
  getDefaultPlayableCharacter,
  moveBagItemInPocket,
} from '../src/core/characters';
import {
  BAG_CLOSED_SPRITE_URL,
  BAG_POCKETS,
  DEFAULT_CHEST_GRID_COLS,
  DEFAULT_CHEST_GRID_ROWS,
  HOMESTEAD_MAIN_CHEST_STORAGE_ID,
  HOMESTEAD_MAIN_CHEST_UID,
  addItemToChest,
  countChestTotalItems,
  countChestUsedCells,
  createEmptyChestStorage,
  depositBagItemToChest,
  depositResourcesFromBagToChest,
  getChestTotalCells,
  getItemGridSize,
  getItemMaxStack,
  getObjectInteractivityConfig,
  moveChestItemInGrid,
  resolveChestStorageId,
  resolveItemBagPocket,
  restoreChestsFromSave,
  serializeChestsToSave,
  sortAndCompactChest,
  withdrawChestItemToBag,
} from '../src/core/gameplay';
import {
  createMapDocument,
  createStarterValleyMap,
  placeObject,
} from '../src/core/map-editor';
import {
  createEmptySavePayload,
  normalizeSavePayload,
  restoreEquipmentFromSaveInventory,
  serializeEquipmentToSaveInventory,
} from '../src/core/save';
import {
  buildObjectInteractionMenu,
  buildWorldCollisionMap,
  findFrontApproachForObject,
  getObjectFrontTiles,
} from '../src/core/world';

describe('Sistema de almacenamiento espacial (Cofre 12×8 + Mochila 4 bolsillos) (#022)', () => {
  it('registra el cofre 2×1 con musgo, cuadrícula 12×8 y los 5 sprites PNG del bolso en public/', () => {
    const asset = getAssetById('struct-chest-wood-mossy');
    expect(asset).toBeDefined();
    expect(asset!.footprint).toEqual({ width: 2, height: 1 });
    expect(asset!.walkable).toBe(false);

    const cfg = getObjectInteractivityConfig('struct-chest-wood-mossy');
    expect(cfg?.mode).toBe('storage');
    expect(cfg?.storage?.gridCols).toBe(DEFAULT_CHEST_GRID_COLS);
    expect(cfg?.storage?.gridRows).toBe(DEFAULT_CHEST_GRID_ROWS);

    const starterMap = createStarterValleyMap();
    const treeRefuge = starterMap.objects.find((o) => o.assetId === 'struct-tree-refuge-abandoned');
    const chest = starterMap.objects.find((o) => o.assetId === 'struct-chest-wood-mossy');
    expect(treeRefuge).toBeDefined();
    expect(chest).toBeDefined();
    expect(Math.hypot(chest!.x - treeRefuge!.x, chest!.y - treeRefuge!.y)).toBeLessThanOrEqual(10);
    expect(chest!.footprint).toEqual({ width: 2, height: 1 });

    // Verificar existencia real de las imágenes ilustradas del bolso, cofre, decoración botánica y libro
    const publicDir = path.resolve(process.cwd(), 'public');
    const urls = [
      BAG_CLOSED_SPRITE_URL,
      ...BAG_POCKETS.map((p) => p.spriteUrl),
      './assets/ui/cofre/chest-interior-bg.jpg',
      './assets/ui/decor/vine-corner-left.png',
      './assets/ui/decor/vine-corner-blossom.png',
      './assets/ui/decor/page-botanical-corner.png',
      './assets/ui/decor/gold-filigree-corner.png',
      './assets/ui/libro/book-cover-vertical.png',
      './assets/ui/libro/book-cover-horizontal-bg.jpg',
      './assets/ui/libro/book-medallion-frame.png',
      './assets/ui/libro/book-lantern-medallion.png',
      './assets/ui/libro/book-open-spread-bg.jpg',
    ];
    for (const rel of urls) {
      const abs = path.join(publicDir, rel.replace(/^\.\//, ''));
      expect(fs.existsSync(abs)).toBe(true);
      expect(fs.statSync(abs).size).toBeGreaterThan(1000);
    }
  });

  it('construye menú contextual con Abrir cofre y contador de ítems y casilleros', () => {
    const asset = getAssetById('struct-chest-wood-mossy')!;
    const chestObj = {
      uid: HOMESTEAD_MAIN_CHEST_UID,
      assetId: asset.id,
      x: 42,
      y: 36,
      rotation: 270 as const,
      footprint: { ...asset.footprint },
    };

    const storageId = resolveChestStorageId(chestObj.uid, asset.id);
    expect(storageId).toBe(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    let chest = createEmptyChestStorage(storageId, { assetId: asset.id });
    // 14 troncos (2×1, max 5 por bloque) => 3 bloques de 2×1 (5 + 5 + 4) = 6 casilleros ocupados
    chest = addItemToChest(chest, 'res-wood-log', 14).chest;
    expect(countChestTotalItems(chest)).toBe(14);
    expect(countChestUsedCells(chest)).toBe(6);

    const menu = buildObjectInteractionMenu(asset, chestObj, {
      chests: new Map([[storageId, chest]]),
    });
    expect(menu.actions[0].kind).toBe('open-storage');
    expect(menu.actions[0].label).toBe('Abrir cofre');
    expect(menu.subtitle).toContain('14 ítems');
    expect(menu.subtitle).toContain('6/96');
  });

  it('aplica tamaños realistas (tronco 2×1 max 5, semilla 1×1 max 10) y auto-organiza la mochila en 4 bolsillos', () => {
    let eq = createStarterEquipmentState();

    // Semillas van automáticamente al bolsillo lateral izquierdo (3×3)
    const leftPocket = getBagItemsByPocket(eq, 'side-left');
    expect(leftPocket.length).toBe(3);
    for (const { item } of leftPocket) {
      expect(item.category).toBe('seed');
      expect(getItemGridSize(item)).toEqual({ w: 1, h: 1 });
      expect(getItemMaxStack(item)).toBe(10);
    }

    // Herramientas y anillo van automáticamente al bolsillo lateral derecho (3×3)
    const rightPocket = getBagItemsByPocket(eq, 'side-right');
    expect(rightPocket.some((e) => e.item.id === 'hand-basic-axe')).toBe(true);
    expect(rightPocket.some((e) => e.item.id === 'acc-clover-ring')).toBe(true);

    // Agregar 12 troncos (2×1, max 5): van automáticamente a `main` en 3 bloques (5 + 5 + 2 = 6 casilleros)
    const woodRes = addItemToBag(eq, 'res-wood-log', 12);
    expect(woodRes.added).toBe(12);
    expect(woodRes.pocket).toBe('main');
    eq = woodRes.state;
    const woodStacks = eq.bagItems.filter((i) => i.id === 'res-wood-log');
    expect(woodStacks).toHaveLength(3);
    expect(woodStacks.map((s) => s.qty)).toEqual([5, 5, 2]);
    expect(woodStacks.every((s) => resolveItemBagPocket(s) === 'main')).toBe(true);

    // Mover un bloque dentro de su bolsillo a una coordenada libre
    const firstWoodIdx = eq.bagItems.findIndex((i) => i.id === 'res-wood-log');
    const moved = moveBagItemInPocket(eq, firstWoodIdx, 6, 3);
    expect(moved.moved).toBe(true);
    const movedWood = moved.state.bagItems.find(
      (i) => i.id === 'res-wood-log' && i.gridX === 6 && i.gridY === 3
    );
    expect(movedWood).toBeDefined();
  });

  it('transfiere grupos completos (drag-drop a celda exacta) o cantidades parciales (clic) y respeta el límite espacial 12×8', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-log', 8).state; // 5 + 3 en `main`
    const firstStackIdx = eq.bagItems.findIndex((i) => i.id === 'res-wood-log' && i.qty === 5);
    expect(firstStackIdx).toBeGreaterThanOrEqual(0);

    let chest = createEmptyChestStorage(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    // Drag & Drop del grupo completo (5 troncos) directo a la celda (4, 2) del cofre
    const dropAll = depositBagItemToChest(eq, chest, firstStackIdx, undefined, { x: 4, y: 2 });
    expect(dropAll.movedQty).toBe(5);
    eq = dropAll.equipment;
    chest = dropAll.chest;
    expect(chest.items[0].gridX).toBe(4);
    expect(chest.items[0].gridY).toBe(2);

    // Clic simple: mover solo 2 de los 3 troncos restantes
    const secondStackIdx = eq.bagItems.findIndex((i) => i.id === 'res-wood-log');
    const partialMove = depositBagItemToChest(eq, chest, secondStackIdx, 2);
    expect(partialMove.movedQty).toBe(2);
    eq = partialMove.equipment;
    chest = partialMove.chest;
    expect(countItemInBag(eq, 'res-wood-log')).toBe(1);
    expect(countChestTotalItems(chest)).toBe(7);

    // Reubicar el stack de 2 troncos dentro del cofre a (0, 7)
    const movedInChest = moveChestItemInGrid(chest, 1, 0, 7);
    expect(movedInChest.moved).toBe(true);
    chest = movedInChest.chest;
    expect(chest.items[1].gridX).toBe(0);
    expect(chest.items[1].gridY).toBe(7);

    // Llenar las 96 celdas del cofre 12×8 con piedras (1×1, max 5 -> 96×5 = 480 uds máximo si todo piedra)
    const bigChest = createEmptyChestStorage('fill-test');
    const fullAttempt = addItemToChest(bigChest, 'res-stone-chunk', 600);
    expect(countChestUsedCells(fullAttempt.chest)).toBe(getChestTotalCells(bigChest));
    expect(fullAttempt.added).toBe(96 * 5);
    expect(fullAttempt.overflow).toBe(600 - 96 * 5);

    // Retirar 3 troncos del cofre a la mochila: vuelven automáticamente al bolsillo `main`
    const withdraw = withdrawChestItemToBag(eq, chest, 0, 3);
    expect(withdraw.movedQty).toBe(3);
    expect(withdraw.targetPocket).toBe('main');
    expect(countItemInBag(withdraw.equipment, 'res-wood-log')).toBe(4);
  });

  it('guarda recursos rápido sin tocar herramientas/semillas y compacta al ordenar', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-log', 9).state;
    eq = addItemToBag(eq, 'crop-golden-wheat', 6).state;
    let chest = createEmptyChestStorage(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    const bulk = depositResourcesFromBagToChest(eq, chest);
    expect(bulk.movedTotal).toBeGreaterThanOrEqual(15);
    expect(countItemInBag(bulk.equipment, 'hand-basic-axe')).toBe(1);
    expect(countItemInBag(bulk.equipment, 'seed-golden-wheat')).toBe(4);
    expect(countItemInBag(bulk.equipment, 'res-wood-log')).toBe(0);

    const sorted = sortAndCompactChest(bulk.chest);
    expect(countChestTotalItems(sorted)).toBe(countChestTotalItems(bulk.chest));
  });

  it('persiste con exactitud Mochila (posiciones y vacía) y Cofre (gridX/gridY) al guardar y recargar', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-golden', 4).state;
    let chest = createEmptyChestStorage(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    // Depositar la madera dorada en la celda exacta (8, 5) del cofre
    const goldIdx = eq.bagItems.findIndex((i) => i.id === 'res-wood-golden');
    const placedGold = depositBagItemToChest(eq, chest, goldIdx, undefined, { x: 8, y: 5 });
    eq = placedGold.equipment;
    chest = placedGold.chest;

    // Vaciar el resto de la mochila dentro del cofre
    while (eq.bagItems.length > 0) {
      const step = depositBagItemToChest(eq, chest, 0);
      expect(step.movedQty).toBeGreaterThan(0);
      eq = step.equipment;
      chest = step.chest;
    }
    expect(eq.bagItems).toHaveLength(0);
    const totalStored = countChestTotalItems(chest);

    const profile = createPlayerCharacterProfile({
      name: 'Ocaso',
      gender: 'masculino',
      speciesId: getDefaultPlayableCharacter().id,
    });
    const payload = createEmptySavePayload(profile, { equipment: eq });
    const fullPayload = {
      ...payload,
      inventory: serializeEquipmentToSaveInventory(
        eq,
        serializeChestsToSave(new Map([[chest.id, chest]]))
      ),
    };

    const roundTripped = normalizeSavePayload(JSON.parse(JSON.stringify(fullPayload)));
    expect(roundTripped).not.toBeNull();

    const restoredEq = restoreEquipmentFromSaveInventory(roundTripped!.inventory);
    const restoredChests = restoreChestsFromSave(roundTripped!.inventory.chests);
    const restoredChest = restoredChests.get(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    expect(restoredEq.bagItems).toHaveLength(0);
    expect(restoredChest).toBeDefined();
    expect(countChestTotalItems(restoredChest!)).toBe(totalStored);
    const goldInChest = restoredChest!.items.find((i) => i.id === 'res-wood-golden');
    expect(goldInChest?.qty).toBe(4);
    expect(goldInChest?.gridX).toBe(8);
    expect(goldInChest?.gridY).toBe(5);
  });

  it('exige pararse frente al cofre para abrirlo y bloquea si hay obstáculos delante (2×1 y futuros 1×1)', () => {
    const map = createMapDocument({
      id: 'test-chest-front',
      name: 'Test Cofre',
      width: 16,
      height: 16,
      baseTerrainId: 'terrain-grass-warm',
    });

    const chestPlaced = placeObject(map, {
      assetId: 'struct-chest-wood-mossy',
      x: 6,
      y: 6,
      footprint: { width: 2, height: 1 },
      rotation: 0,
    });
    expect(chestPlaced).not.toBeNull();

    expect(getObjectFrontTiles(chestPlaced!)).toEqual([
      { x: 6, y: 7 },
      { x: 7, y: 7 },
    ]);

    expect(
      getObjectFrontTiles({
        uid: 'small-treasure',
        assetId: 'res-crate-wood',
        x: 10,
        y: 10,
        footprint: { width: 1, height: 1 },
        rotation: 90,
      })
    ).toEqual([{ x: 9, y: 10 }]);

    const openCollision = buildWorldCollisionMap(map);

    const fromBehind = findFrontApproachForObject(map, openCollision, chestPlaced!, 6.5, 5.5);
    expect(fromBehind.ok).toBe(true);
    if (fromBehind.ok) {
      expect(fromBehind.alreadyInFront).toBe(false);
      expect(Math.floor(fromBehind.waypoint.z)).toBe(7);
      expect(fromBehind.waypoints.length).toBeGreaterThan(0);
    }

    const fromFront = findFrontApproachForObject(map, openCollision, chestPlaced!, 6.5, 7.5);
    expect(fromFront.ok).toBe(true);
    if (fromFront.ok) {
      expect(fromFront.alreadyInFront).toBe(true);
    }

    placeObject(map, {
      assetId: 'res-rock-mossy',
      x: 6,
      y: 7,
      footprint: { width: 1, height: 1 },
      rotation: 0,
    });
    placeObject(map, {
      assetId: 'res-rock-mossy',
      x: 7,
      y: 7,
      footprint: { width: 1, height: 1 },
      rotation: 0,
    });
    const blockedCollision = buildWorldCollisionMap(map);
    const blocked = findFrontApproachForObject(map, blockedCollision, chestPlaced!, 6.5, 5.5);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.obstacleLabel).toBe('Roca');
      expect(blocked.message).toContain('frente');
    }
  });
});
