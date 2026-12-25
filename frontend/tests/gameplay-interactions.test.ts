import { describe, expect, it } from 'vitest';
import { getAssetById } from '../src/assets/library';
import {
  addItemToBag,
  consumeItemFromBag,
  countItemInBag,
  createStarterEquipmentState,
  equipItemFromBag,
} from '../src/core/characters/equipment';
import {
  advanceFarmPlot,
  applyHarvestHit,
  computeHitsToHarvest,
  computeSecondsToHarvest,
  createPlantedFarmPlot,
  createRegrowingObjectState,
  formatRarityStars,
  getDefaultGameplayConfig,
  getObjectInteractivityConfig,
  harvestFarmPlot,
  inspectFarmPlot,
  inspectRegrowingObject,
  makeFarmPlotKey,
  recoverOrphanRegrowingStumps,
  resolveHarvestTool,
  restoreFarmPlotsFromSave,
  restoreRegrowingObjectsFromSave,
  serializeFarmPlotsToSave,
  serializeRegrowingObjectsToSave,
  validateGameplayConfig,
  waterFarmPlot,
  type ObjectRuntimeHealth,
} from '../src/core/gameplay';
import {
  restoreEquipmentFromSaveInventory,
  serializeEquipmentToSaveInventory,
} from '../src/core/save/save-serializer';
import { buildObjectInteractionMenu } from '../src/core/world/interactions';
import { computePlayerHitboxSpec } from '../src/scenes/world/player-mesh';

describe('Sistema de interactividad de objetos, tala por PS y granja (#021)', () => {
  it('valida el catálogo base gameplay-data.json y el cálculo de golpes PS / herramienta', () => {
    const cfg = getDefaultGameplayConfig();
    const validation = validateGameplayConfig(cfg);
    expect(validation.valid).toBe(true);
    expect(validation.errors).toEqual([]);

    const pine = getObjectInteractivityConfig('tree-pine-deep');
    expect(pine?.mode).toBe('harvestable');
    expect(pine?.maxHp).toBe(50);
    expect(pine?.requiredToolKind).toBe('axe');

    // Árbol 50 PS con Hacha Básica (10 PS, 1.0 golpe/s) => 5 golpes / 5.0 s
    expect(computeHitsToHarvest(50, 10)).toBe(5);
    expect(computeSecondsToHarvest(50, 10, 1.0)).toBe(5);

    // Árbol 50 PS con futura hacha mejorada (25 PS, 1.25 golpes/s) => 2 golpes / 1.6 s
    expect(computeHitsToHarvest(50, 25)).toBe(2);
    expect(computeSecondsToHarvest(50, 25, 1.25)).toBe(1.6);
  });

  it('tala un árbol de 50 PS exactamente en 5 hachazos de 10 PS entregando troncos y tocón', () => {
    const pineConfig = getObjectInteractivityConfig('tree-pine-deep')!;
    const starter = createStarterEquipmentState();

    // Detecta el Hacha Básica en la bolsa inicial (auto-equipable)
    const resolved = resolveHarvestTool(starter, pineConfig);
    expect(resolved.ok).toBe(true);
    expect(resolved.toolItem?.id).toBe('hand-basic-axe');
    expect(resolved.attackDamage).toBe(10);
    expect(resolved.bagIndexToAutoEquip).not.toBeNull();

    // Si se equipa, ya la toma desde `hand`
    const equipped = equipItemFromBag(starter, resolved.bagIndexToAutoEquip!).state;
    const resolvedEquipped = resolveHarvestTool(equipped, pineConfig);
    expect(resolvedEquipped.ok).toBe(true);
    expect(resolvedEquipped.bagIndexToAutoEquip).toBeNull();

    const healthMap = new Map<string, ObjectRuntimeHealth>();
    for (let hit = 1; hit <= 4; hit += 1) {
      const step = applyHarvestHit(healthMap, 'obj-pine-1', pineConfig, 10, 1000 * hit, () => 0);
      expect(step.destroyed).toBe(false);
      expect(step.currentHp).toBe(50 - hit * 10);
      expect(step.drops).toEqual([]);
    }

    const finalHit = applyHarvestHit(healthMap, 'obj-pine-1', pineConfig, 10, 5000, () => 0);
    expect(finalHit.destroyed).toBe(true);
    expect(finalHit.currentHp).toBe(0);
    expect(finalHit.leaveAssetId).toBe('res-stump');
    expect(finalHit.drops.length).toBeGreaterThan(0);
    expect(finalHit.drops[0].itemId).toBe('res-wood-log');
    expect(finalHit.drops[0].qty).toBeGreaterThanOrEqual(3);

    // Sumar troncos obtenidos a la bolsa apilados
    const afterLoot = addItemToBag(equipped, 'res-wood-log', finalHit.drops[0].qty);
    expect(afterLoot.added).toBe(finalHit.drops[0].qty);
    expect(countItemInBag(afterLoot.state, 'res-wood-log')).toBe(finalHit.drops[0].qty);

    // Si no tiene hacha ni en mano ni en bolsa, bloquea la tala con mensaje claro
    const noAxeState = {
      ...starter,
      bagItems: starter.bagItems.filter((i) => i.id !== 'hand-basic-axe'),
    };
    const blocked = resolveHarvestTool(noAxeState, pineConfig);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('hacha');
  });

  it('ejecuta el ciclo completo de cultivo (semilla -> riego -> brote -> fruto -> cosecha y rebrote)', () => {
    const starter = createStarterEquipmentState();
    expect(countItemInBag(starter, 'seed-golden-wheat')).toBe(4);

    // Consumir 1 semilla al plantar
    const consumed = consumeItemFromBag(starter, 'seed-golden-wheat', 1);
    expect(consumed.consumed).toBe(true);
    expect(countItemInBag(consumed.state, 'seed-golden-wheat')).toBe(3);

    // Trigo Dorado: waterIntervalSec=20, sproutAfterSec=15, fruitAfterSec=25 (total 40s)
    const t0 = 1_700_000_000_000;
    let plot = createPlantedFarmPlot(10, 12, 'seed-golden-wheat', t0);
    let info = inspectFarmPlot(plot, t0 + 10_000);
    expect(info.stage).toBe('seed');
    expect(info.needsWater).toBe(true);
    // Sin regar no crece
    expect(info.plot.growthSec).toBe(0);

    // 1er riego en t0 + 10s -> dura 20s húmeda (gana 20s -> supera sproutAfterSec=15s -> brote!)
    plot = waterFarmPlot(plot, t0 + 10_000);
    info = inspectFarmPlot(plot, t0 + 25_000); // +15s regado
    expect(info.stage).toBe('sprout');
    expect(info.needsWater).toBe(false);
    expect(info.waterRemainingSec).toBe(5);

    // Tras 25s desde el 1er riego, se secó a los 20s y pide riego nuevamente
    plot = advanceFarmPlot(plot, t0 + 35_000);
    info = inspectFarmPlot(plot, t0 + 35_000);
    expect(info.stage).toBe('sprout');
    expect(info.needsWater).toBe(true);
    expect(info.plot.growthSec).toBe(20);

    // 2do riego -> +20s más = 40s totales => maduro!
    plot = waterFarmPlot(plot, t0 + 35_000);
    info = inspectFarmPlot(plot, t0 + 55_000);
    expect(info.stage).toBe('mature');
    expect(info.progressPercent).toBe(100);

    const harvested = harvestFarmPlot(plot, t0 + 55_000, () => 0);
    expect(harvested).not.toBeNull();
    expect(harvested!.itemId).toBe('crop-golden-wheat');
    expect(harvested!.qty).toBe(2);
    expect(harvested!.regrew).toBe(false);
    expect(harvested!.nextPlot).toBeNull();

    // Baya del Valle (`regrows: true`): tras cosechar vuelve a etapa brote
    let berry = createPlantedFarmPlot(11, 12, 'seed-valley-berry', t0);
    berry = waterFarmPlot(berry, t0);
    berry = advanceFarmPlot(berry, t0 + 25_000);
    berry = waterFarmPlot(berry, t0 + 25_000);
    const berryHarvest = harvestFarmPlot(berry, t0 + 50_000, () => 0);
    expect(berryHarvest).not.toBeNull();
    expect(berryHarvest!.regrew).toBe(true);
    expect(berryHarvest!.nextPlot).not.toBeNull();
    expect(inspectFarmPlot(berryHarvest!.nextPlot!, t0 + 50_000).stage).toBe('sprout');

    // Regresión B-010: avanzar en muchos ticks cortos (503ms) no debe perder precisión al llegar a madurez exacta
    let tickPlot = waterFarmPlot(createPlantedFarmPlot(3, 3, 'seed-golden-wheat', t0), t0);
    let now = t0;
    for (let i = 0; i < 40; i += 1) {
      now += 503;
      tickPlot = advanceFarmPlot(tickPlot, now);
    }
    tickPlot = waterFarmPlot(tickPlot, now);
    for (let i = 0; i < 40; i += 1) {
      now += 503;
      tickPlot = advanceFarmPlot(tickPlot, now);
    }
    expect(inspectFarmPlot(tickPlot, now).stage).toBe('mature');
  });

  it('persiste stacks de bolsa y parcelas cultivadas en SaveSerializer', () => {
    let eq = createStarterEquipmentState();
    eq = addItemToBag(eq, 'res-wood-log', 7).state;
    const savedInv = serializeEquipmentToSaveInventory(eq);
    // Troncos de madera (2×1) se acumulan de a 5 por bloque -> 7 unidades = 5 + 2
    const woodStacks = savedInv.bagStacks?.filter((s) => s.itemId === 'res-wood-log') ?? [];
    expect(woodStacks.reduce((sum, s) => sum + s.qty, 0)).toBe(7);
    expect(woodStacks.every((s) => s.qty <= 5)).toBe(true);

    const restoredEq = restoreEquipmentFromSaveInventory(savedInv);
    expect(countItemInBag(restoredEq, 'res-wood-log')).toBe(7);
    expect(countItemInBag(restoredEq, 'seed-golden-wheat')).toBe(4);

    const t0 = 1_700_000_000_000;
    const planted = waterFarmPlot(createPlantedFarmPlot(4, 6, 'seed-sweet-carrot', t0), t0);
    const serializedCrops = serializeFarmPlotsToSave([planted], t0 + 14_000);
    expect(serializedCrops).toHaveLength(1);
    expect(serializedCrops[0].stage).toBe(1); // sproutAfterSec=12s

    const restoredPlots = restoreFarmPlotsFromSave(serializedCrops, t0 + 14_000);
    const restoredPlot = restoredPlots.get(makeFarmPlotKey(4, 6));
    expect(restoredPlot).toBeDefined();
    expect(inspectFarmPlot(restoredPlot!, t0 + 14_000).stage).toBe('sprout');
  });

  it('construye menús contextuales inmersivos (sin exponer PS/daño in-game) y gestiona rarezas y rebrote de árboles', () => {
    const starter = createStarterEquipmentState();
    const pineAsset = getAssetById('tree-pine-deep')!;
    const pineMenu = buildObjectInteractionMenu(
      pineAsset,
      {
        uid: 'p1',
        assetId: 'tree-pine-deep',
        x: 5,
        y: 5,
        rotation: 0,
        footprint: { ...pineAsset.footprint },
      },
      { equipment: starter }
    );
    // In-game NO se exponen números de PS ni cantidad de golpes al jugador
    expect(pineMenu.subtitle).toContain('★☆☆☆☆');
    expect(pineMenu.subtitle).not.toContain('PS');
    expect(pineMenu.subtitle).not.toContain('golpes');
    expect(pineMenu.actions[0].kind).toBe('harvest');

    // Tiers de rareza de árboles: 1★ (Pino de Bosque / Roble de Pradera), 2★ (Pino Soleado), 3★ (Roble Dorado)
    const pineDeep = getObjectInteractivityConfig('tree-pine-deep')!;
    const oakMeadow = getObjectInteractivityConfig('tree-oak-meadow')!;
    const pineSunlit = getObjectInteractivityConfig('tree-pine-sunlit')!;
    const oakGolden = getObjectInteractivityConfig('tree-oak-autumn')!;
    expect(pineDeep.rarityTier).toBe(1);
    expect(oakMeadow.rarityTier).toBe(1);
    expect(pineSunlit.rarityTier).toBe(2);
    expect(oakGolden.rarityTier).toBe(3);
    expect(formatRarityStars(oakGolden.rarityTier)).toBe('★★★☆☆');

    // A mayor tier: menor cantidad de recompensa, mayor calidad de madera y mayor tiempo de crecimiento
    expect(pineDeep.drops[0].maxQty).toBeGreaterThan(oakGolden.drops[0].maxQty);
    expect(pineSunlit.drops[0].itemId).toBe('res-wood-sunlit');
    expect(oakGolden.drops[0].itemId).toBe('res-wood-golden');
    expect(pineDeep.regrowth!.sproutAfterSec).toBe(300);
    expect(pineDeep.regrowth!.adultAfterSproutSec).toBe(300);
    expect(pineSunlit.regrowth!.sproutAfterSec).toBeGreaterThan(pineDeep.regrowth!.sproutAfterSec);
    expect(oakGolden.regrowth!.sproutAfterSec).toBeGreaterThan(pineSunlit.regrowth!.sproutAfterSec);

    // Ciclo de regeneración de árbol Tier 1: 0..299s tocón -> 300..599s brote -> >=600s adulto
    const t0 = 1_700_000_000_000;
    const regrow = createRegrowingObjectState({
      originalUid: 'tree-1',
      placeholderUid: 'rep-stump-1',
      originalAssetId: 'tree-pine-deep',
      originalX: 5,
      originalY: 5,
      originalRotation: 0,
      stumpX: 5,
      stumpY: 5,
      regrowth: pineDeep.regrowth!,
      felledAtMs: t0,
    });
    expect(inspectRegrowingObject(regrow, t0 + 120_000).stage).toBe('stump');
    const saplingInfo = inspectRegrowingObject(regrow, t0 + 300_000);
    expect(saplingInfo.stage).toBe('sapling');
    expect(saplingInfo.playerMessage).toBe('Este árbol aún está creciendo. Dale tiempo.');
    expect(inspectRegrowingObject(regrow, t0 + 600_000).stage).toBe('adult');

    // Menú contextual sobre el brote: muestra mensaje de crecimiento y NO ofrece talar
    const stumpAsset = getAssetById('res-stump')!;
    const saplingMenu = buildObjectInteractionMenu(
      stumpAsset,
      {
        uid: 'rep-stump-1',
        assetId: 'res-stump',
        x: 5,
        y: 5,
        rotation: 0,
        footprint: { ...stumpAsset.footprint },
      },
      {
        equipment: starter,
        regrowingNodes: new Map([['rep-stump-1', regrow]]),
        nowMs: t0 + 320_000,
      }
    );
    expect(saplingMenu.title).toContain('Brote');
    expect(saplingMenu.subtitle).toContain('Este árbol aún está creciendo. Dale tiempo.');
    expect(saplingMenu.actions.some((a) => a.kind === 'harvest')).toBe(false);

    // Serialización y restauración offline de árboles en regeneración
    const serializedRegrow = serializeRegrowingObjectsToSave([regrow]);
    const restoredMid = restoreRegrowingObjectsFromSave(serializedRegrow, t0 + 350_000);
    expect(restoredMid.active.size).toBe(1);
    expect(restoredMid.maturedOriginalUids).toEqual([]);
    const restoredMature = restoreRegrowingObjectsFromSave(serializedRegrow, t0 + 650_000);
    expect(restoredMature.active.size).toBe(0);
    expect(restoredMature.maturedOriginalUids).toEqual(['tree-1']);

    // Recuperación automática de tocones huérfanos de partidas previas
    const tsStr = t0.toString(36);
    const recovered = recoverOrphanRegrowingStumps(
      [
        {
          uid: 'tree-old-1',
          assetId: 'tree-pine-deep',
          x: 12,
          y: 14,
          rotation: 0,
          footprint: { width: 2, height: 2 },
        },
      ],
      new Set(['tree-old-1']),
      [{ id: `rep_tree-old-1_${tsStr}`, assetId: 'res-stump', x: 12, y: 14 }],
      new Map(),
      t0 + 310_000
    );
    expect(recovered).toHaveLength(1);
    expect(inspectRegrowingObject(recovered[0], t0 + 310_000).stage).toBe('sapling');

    const soilAsset = getAssetById('terrain-soil-tilled')!;
    const soilObj = {
      uid: 's1',
      assetId: 'terrain-soil-tilled',
      x: 8,
      y: 8,
      rotation: 0 as const,
      footprint: { ...soilAsset.footprint },
    };
    const emptyPlotMenu = buildObjectInteractionMenu(soilAsset, soilObj, { equipment: starter });
    const plantMenuAction = emptyPlotMenu.actions.find((a) => a.kind === 'open-submenu');
    expect(plantMenuAction).toBeDefined();
    expect(plantMenuAction?.label).toBe('Sembrar');
    expect(plantMenuAction?.submenu?.actions.some((a) => a.kind === 'plant-seed')).toBe(true);
    expect(plantMenuAction?.submenu?.actions[0].badge).toMatch(/^×\d+$/);

    const farmPlots = new Map([
      [makeFarmPlotKey(8, 8), createPlantedFarmPlot(8, 8, 'seed-golden-wheat', t0)],
    ]);
    const seededPlotMenu = buildObjectInteractionMenu(soilAsset, soilObj, {
      equipment: starter,
      farmPlots,
      nowMs: t0,
    });
    expect(seededPlotMenu.actions[0].kind).toBe('water-crop');
  });

  it('calcula un hitbox ovalado compacto (cabeza y torso) que no invade celdas vecinas (B-011)', () => {
    const baseSize = 1.91; // 1.56 * FORESHORTEN_COMPENSATION
    const spec = computePlayerHitboxSpec(baseSize, baseSize);
    expect(spec.width).toBeLessThan(0.55);
    expect(spec.height).toBeLessThan(0.95);
    expect(spec.centerY).toBeGreaterThan(0.5);
    expect(spec.centerY).toBeLessThan(0.9);
  });
});
