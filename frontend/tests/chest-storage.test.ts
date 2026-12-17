import { describe, expect, it } from 'vitest';
import { getAssetById } from '../src/assets/library';
import {
  addItemToBag,
  countItemInBag,
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  getDefaultPlayableCharacter,
} from '../src/core/characters';
import {
  DEFAULT_CHEST_CAPACITY_ITEMS,
  HOMESTEAD_MAIN_CHEST_STORAGE_ID,
  HOMESTEAD_MAIN_CHEST_UID,
  addItemToChest,
  countChestTotalItems,
  createEmptyChestStorage,
  depositBagItemToChest,
  depositResourcesFromBagToChest,
  getObjectInteractivityConfig,
  resolveChestStorageId,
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

describe('Sistema de almacenamiento en Cofre (500 ítems) y persistencia (#022)', () => {
  it('registra el cofre 2×1 con musgo en el catálogo, gameplay-data y junto a la cabaña inicial', () => {
    const asset = getAssetById('struct-chest-wood-mossy');
    expect(asset).toBeDefined();
    expect(asset!.footprint).toEqual({ width: 2, height: 1 });
    expect(asset!.walkable).toBe(false);

    const cfg = getObjectInteractivityConfig('struct-chest-wood-mossy');
    expect(cfg?.mode).toBe('storage');
    expect(cfg?.storage?.capacityItems).toBe(500);

    const starterMap = createStarterValleyMap();
    const cabin = starterMap.objects.find((o) => o.assetId === 'struct-cabin-ruined');
    const chest = starterMap.objects.find((o) => o.assetId === 'struct-chest-wood-mossy');
    expect(cabin).toBeDefined();
    expect(chest).toBeDefined();
    // Ubicado al costado derecho de la cabaña
    expect(chest!.x).toBe(cabin!.x + 4);
    expect(chest!.footprint).toEqual({ width: 2, height: 1 });
  });

  it('construye menú contextual con Abrir cofre y contador de ítems guardados', () => {
    const asset = getAssetById('struct-chest-wood-mossy')!;
    const chestObj = {
      uid: HOMESTEAD_MAIN_CHEST_UID,
      assetId: asset.id,
      x: 42,
      y: 38,
      rotation: 0 as const,
      footprint: { ...asset.footprint },
    };

    const storageId = resolveChestStorageId(chestObj.uid, asset.id);
    expect(storageId).toBe(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    let chest = createEmptyChestStorage(storageId, { assetId: asset.id });
    chest = addItemToChest(chest, 'res-wood-log', 14).chest;

    const menu = buildObjectInteractionMenu(asset, chestObj, {
      chests: new Map([[storageId, chest]]),
    });
    expect(menu.actions[0].kind).toBe('open-storage');
    expect(menu.actions[0].label).toBe('Abrir cofre');
    expect(menu.subtitle).toContain('14 / 500');
  });

  it('transfiere ítems (de a 1 o stack completo) entre Mochila y Cofre respetando el tope de 500 ítems', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-log', 25).state;
    const woodIdx = eq.bagItems.findIndex((i) => i.id === 'res-wood-log');
    expect(woodIdx).toBeGreaterThanOrEqual(0);

    let chest = createEmptyChestStorage(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    // Depositar 1 unidad
    const depOne = depositBagItemToChest(eq, chest, woodIdx, 1);
    expect(depOne.movedQty).toBe(1);
    eq = depOne.equipment;
    chest = depOne.chest;
    expect(countItemInBag(eq, 'res-wood-log')).toBe(24);
    expect(countChestTotalItems(chest)).toBe(1);

    // Depositar el resto del stack
    const woodIdx2 = eq.bagItems.findIndex((i) => i.id === 'res-wood-log');
    const depAll = depositBagItemToChest(eq, chest, woodIdx2);
    expect(depAll.movedQty).toBe(24);
    eq = depAll.equipment;
    chest = depAll.chest;
    expect(countItemInBag(eq, 'res-wood-log')).toBe(0);
    expect(countChestTotalItems(chest)).toBe(25);

    // Llenar el cofre hasta 495 unidades y probar depósito parcial que choca con el límite de 500
    chest = addItemToChest(chest, 'res-stone-chunk', 470).chest;
    expect(countChestTotalItems(chest)).toBe(495);

    eq = addItemToBag(eq, 'res-plant-fiber', 12).state;
    const fiberIdx = eq.bagItems.findIndex((i) => i.id === 'res-plant-fiber');
    const partial = depositBagItemToChest(eq, chest, fiberIdx);
    expect(partial.movedQty).toBe(5);
    expect(countChestTotalItems(partial.chest)).toBe(DEFAULT_CHEST_CAPACITY_ITEMS);
    expect(countItemInBag(partial.equipment, 'res-plant-fiber')).toBe(7);
    expect(partial.message).toContain('500');

    // Retirar 10 troncos del cofre hacia la mochila
    const woodChestIdx = partial.chest.items.findIndex((i) => i.id === 'res-wood-log');
    const withdraw = withdrawChestItemToBag(partial.equipment, partial.chest, woodChestIdx, 10);
    expect(withdraw.movedQty).toBe(10);
    expect(countItemInBag(withdraw.equipment, 'res-wood-log')).toBe(10);
    expect(countChestTotalItems(withdraw.chest)).toBe(490);
  });

  it('guarda recursos rápido sin tocar herramientas/semillas y compacta al ordenar', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-log', 12).state;
    eq = addItemToBag(eq, 'crop-golden-wheat', 6).state;
    let chest = createEmptyChestStorage(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    const bulk = depositResourcesFromBagToChest(eq, chest);
    expect(bulk.movedTotal).toBeGreaterThanOrEqual(18);
    // Las herramientas y semillas siguen en la mochila
    expect(countItemInBag(bulk.equipment, 'hand-basic-axe')).toBe(1);
    expect(countItemInBag(bulk.equipment, 'seed-golden-wheat')).toBe(4);
    expect(countItemInBag(bulk.equipment, 'res-wood-log')).toBe(0);

    const sorted = sortAndCompactChest(bulk.chest);
    expect(countChestTotalItems(sorted)).toBe(countChestTotalItems(bulk.chest));
  });

  it('persiste con exactitud Mochila (incluso vacía) y Cofre al guardar y recargar partida', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-golden', 8).state;
    let chest = createEmptyChestStorage(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    // Vaciar toda la mochila dentro del cofre
    while (eq.bagItems.length > 0) {
      const step = depositBagItemToChest(eq, chest, 0);
      expect(step.movedQty).toBeGreaterThan(0);
      eq = step.equipment;
      chest = step.chest;
    }
    expect(eq.bagItems).toHaveLength(0);
    const totalStored = countChestTotalItems(chest);
    expect(totalStored).toBeGreaterThan(10);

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

    // Simular paso por JSON / BD / localStorage
    const roundTripped = normalizeSavePayload(JSON.parse(JSON.stringify(fullPayload)));
    expect(roundTripped).not.toBeNull();

    const restoredEq = restoreEquipmentFromSaveInventory(roundTripped!.inventory);
    const restoredChests = restoreChestsFromSave(roundTripped!.inventory.chests);
    const restoredChest = restoredChests.get(HOMESTEAD_MAIN_CHEST_STORAGE_ID);

    // La mochila vuelve vacía (no re-otorga ítems iniciales duplicados) y el cofre mantiene exactamente lo guardado
    expect(restoredEq.bagItems).toHaveLength(0);
    expect(restoredChest).toBeDefined();
    expect(countChestTotalItems(restoredChest!)).toBe(totalStored);
    expect(restoredChest!.items.some((i) => i.id === 'res-wood-golden' && i.qty === 8)).toBe(true);
    expect(restoredChest!.items.some((i) => i.id === 'hand-basic-axe')).toBe(true);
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

    // Con rotación 0°, el frente (+Z) del cofre 2×1 en (6,6) son los tiles (6,7) y (7,7)
    expect(getObjectFrontTiles(chestPlaced!)).toEqual([
      { x: 6, y: 7 },
      { x: 7, y: 7 },
    ]);

    // Un cofre chico (1×1) rotado a 90° (frente hacia -X / Oeste) exige pararse en (x-1, y)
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

    // Si el jugador está detrás del cofre (6.5, 5.5), NO está frente a él: debe caminar al frente (y=7)
    const fromBehind = findFrontApproachForObject(map, openCollision, chestPlaced!, 6.5, 5.5);
    expect(fromBehind.ok).toBe(true);
    if (fromBehind.ok) {
      expect(fromBehind.alreadyInFront).toBe(false);
      expect(Math.floor(fromBehind.waypoint.z)).toBe(7);
      expect(fromBehind.waypoints.length).toBeGreaterThan(0);
    }

    // Si ya está parado frente al cofre (6.5, 7.5), habilita apertura inmediata
    const fromFront = findFrontApproachForObject(map, openCollision, chestPlaced!, 6.5, 7.5);
    expect(fromFront.ok).toBe(true);
    if (fromFront.ok) {
      expect(fromFront.alreadyInFront).toBe(true);
    }

    // Si colocamos rocas tapando AMBOS tiles frontales (6,7) y (7,7), aunque el jugador esté pegado atrás,
    // no puede ponerse frente al cofre y se bloquea la apertura indicando el obstáculo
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
