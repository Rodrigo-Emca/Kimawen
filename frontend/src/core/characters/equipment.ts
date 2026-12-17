import { CHARACTER_STAT_LIST } from './catalog';
import { getGameplayItemById, getGameplayItems } from '../gameplay/catalog';
import {
  TOTAL_BAG_GRID_CELLS,
  ensureBagItemsPlacedInPockets,
  findFirstFreeSpotInGrid,
  getBagPocketSpec,
  getItemGridSize,
  getItemMaxStack,
  moveOrMergeItemInGrid,
  packItemsIntoGrid,
  resolveItemBagPocket,
} from '../gameplay/spatial-inventory';
import type {
  BagPocketId,
  CropSeedProfile,
  GameplayItemDefinition,
  ItemToolStats,
  RarityTier,
} from '../gameplay/types';
import type { CharacterStatKey, CharacterStats } from './types';

/** Rango natural de los atributos de un personaje (sin equipamiento). */
export const NATURAL_STAT_MAX = 10;

/** Extra máximo que pueden aportar el equipamiento y los objetos por encima de la base. */
export const EQUIPMENT_EXTRA_STAT_MAX = 5;

/** Tope visual total en la barra de stats (`0..10` natural + hasta `+5` extra = `15`). */
export const TOTAL_STAT_DISPLAY_MAX = NATURAL_STAT_MAX + EQUIPMENT_EXTRA_STAT_MAX;

export type EquipmentSlotId = 'head' | 'body' | 'feet' | 'hand' | 'accessory' | 'bag';

export interface EquipmentSlotMeta {
  readonly id: EquipmentSlotId;
  readonly label: string;
  readonly icon: string;
}

export const EQUIPMENT_SLOTS: readonly EquipmentSlotMeta[] = [
  { id: 'head', label: 'Sombrero', icon: '👒' },
  { id: 'body', label: 'Vestimenta', icon: '👘' },
  { id: 'feet', label: 'Calzado', icon: '👢' },
  { id: 'hand', label: 'Herramienta / Bastón', icon: '🪄' },
  { id: 'accessory', label: 'Accesorio', icon: '💍' },
  { id: 'bag', label: 'Bolsa equipada', icon: '🎒' },
] as const;

export interface InventoryItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly category: 'equipment' | 'consumable' | 'resource' | 'seed';
  readonly slot?: EquipmentSlotId;
  readonly description: string;
  readonly statModifiers?: Readonly<Partial<Record<CharacterStatKey, number>>>;
  readonly bagCapacity?: number;
  readonly locked?: boolean;
  /** Cantidad apilada en este bloque de cuadrícula (1 por defecto). */
  readonly qty?: number;
  readonly stackable?: boolean;
  readonly maxStack?: number;
  readonly gridW?: number;
  readonly gridH?: number;
  readonly gridX?: number;
  readonly gridY?: number;
  readonly pocket?: BagPocketId;
  readonly rarityTier?: RarityTier;
  readonly toolStats?: ItemToolStats;
  readonly cropProfile?: CropSeedProfile;
}

export interface PlayerEquipmentState {
  readonly equipped: Readonly<Record<EquipmentSlotId, InventoryItemDefinition | null>>;
  readonly bagItems: readonly InventoryItemDefinition[];
}

export interface EffectiveStatBreakdown {
  readonly key: CharacterStatKey;
  readonly base: number;
  readonly rawBonus: number;
  /** Bonus efectivo aplicado (tope positivo +5 desde equipamiento). */
  readonly bonus: number;
  /** Valor efectivo final (`0..15`). */
  readonly total: number;
  /** Parte del total dentro del tramo natural `0..10`. */
  readonly naturalPortion: number;
  /** Parte del total que sobresale en el tramo extra `10..15`. */
  readonly overflowPortion: number;
}

export interface ActivityBonusItem {
  readonly id: string;
  readonly label: string;
  readonly statKey: CharacterStatKey;
  readonly statShortLabel: string;
  readonly valueText: string;
  readonly detail: string;
  readonly isBoosted: boolean;
}

export interface ActivityBonusGroup {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly items: readonly ActivityBonusItem[];
}

export const STARTER_LINEN_TUNIC: InventoryItemDefinition = {
  id: 'body-linen-tunic',
  name: 'Túnica de Lino Básica',
  icon: '👘',
  category: 'equipment',
  slot: 'body',
  gridW: 2,
  gridH: 2,
  pocket: 'main',
  description: 'Vestimenta inicial de viajero en lino natural y cuerda de cáñamo.',
};

export const STARTER_TRAVEL_BAG: InventoryItemDefinition = {
  id: 'bag-traveler-basic',
  name: 'Mochila de Viajero',
  icon: '🎒',
  category: 'equipment',
  slot: 'bag',
  description: 'Mochila gastada de tela con 4 bolsillos auto-organizados (68 casilleros en total).',
  bagCapacity: TOTAL_BAG_GRID_CELLS,
  locked: true,
};

/**
 * Ítems piloto inspirados en `docs/biblia-de-personajes.md` (Sección 6.2 · Trade-offs)
 * para probar el equipamiento en vivo y ver cómo varían los stats y bonus de actividad.
 */
export const PILOT_SAMPLE_BAG_ITEMS: readonly InventoryItemDefinition[] = [
  {
    id: 'feet-explorer-boots',
    name: 'Botas Ligeras de Explorador',
    icon: '👢',
    category: 'equipment',
    slot: 'feet',
    gridW: 2,
    gridH: 1,
    pocket: 'main',
    description: 'Suela flexible para caminar más ágil por senderos del valle.',
    statModifiers: { agilidad: 2, fuerza: -1 },
  },
  {
    id: 'hand-arcane-staff',
    name: 'Báculo Canalizador',
    icon: '🪄',
    category: 'equipment',
    slot: 'hand',
    gridW: 2,
    gridH: 1,
    pocket: 'main',
    description: 'Habilita y amplifica la magia arcana a costa de algo de ligereza.',
    statModifiers: { inteligencia: 3, agilidad: -1 },
  },
  {
    id: 'head-straw-hat',
    name: 'Sombrero Campestre',
    icon: '👒',
    category: 'equipment',
    slot: 'head',
    gridW: 2,
    gridH: 1,
    pocket: 'main',
    description: 'Protege del sol del valle y mejora la concentración en la huerta.',
    statModifiers: { destreza: 2, energia: 1 },
  },
  {
    id: 'body-merchant-cloak',
    name: 'Atuendo de Mercader',
    icon: '🧥',
    category: 'equipment',
    slot: 'body',
    gridW: 2,
    gridH: 2,
    pocket: 'main',
    description: 'Prenda elegante con bolsillos ocultos que favorece el trato comercial.',
    statModifiers: { carisma: 2, resistencia: 1, fuerza: -1 },
  },
  {
    id: 'acc-clover-ring',
    name: 'Anillo de Trébol Dorado',
    icon: '💍',
    category: 'equipment',
    slot: 'accessory',
    gridW: 1,
    gridH: 1,
    pocket: 'side-right',
    description: 'Pequeño amuleto artesanal asociado a hallazgos afortunados.',
    statModifiers: { suerte: 2, carisma: 1 },
  },
  {
    id: 'res-valley-apple',
    name: 'Manzana del Valle',
    icon: '🍎',
    category: 'consumable',
    stackable: true,
    maxStack: 8,
    gridW: 1,
    gridH: 1,
    pocket: 'front',
    description: 'Fruta fresca recolectada en la pradera. (Uso consumible en próximas etapas).',
  },
] as const;

export function toInventoryItemFromGameplay(
  def: GameplayItemDefinition,
  qty = 1
): InventoryItemDefinition {
  const safeQty = Math.max(1, Math.floor(qty));
  if (def.category === 'tool') {
    return {
      id: def.id,
      name: def.name,
      icon: def.icon,
      category: 'equipment',
      slot: 'hand',
      description: def.description,
      statModifiers: def.statModifiers,
      rarityTier: def.rarityTier,
      toolStats: def.toolStats,
      stackable: false,
      maxStack: 1,
      gridW: def.gridW ?? 1,
      gridH: def.gridH ?? 2,
      pocket: def.pocket ?? 'side-right',
      qty: 1,
    };
  }
  const cappedMaxStack = def.stackable ? Math.min(10, Math.max(1, def.maxStack)) : 1;
  return {
    id: def.id,
    name: def.name,
    icon: def.icon,
    category: def.category,
    description: def.description,
    rarityTier: def.rarityTier,
    stackable: def.stackable,
    maxStack: cappedMaxStack,
    gridW: def.gridW,
    gridH: def.gridH,
    pocket: def.pocket,
    qty: def.stackable ? Math.min(cappedMaxStack, safeQty) : 1,
    cropProfile: def.cropProfile,
  };
}

export function createStarterEquipmentState(): PlayerEquipmentState {
  const starterGameplayItems: InventoryItemDefinition[] = [];
  for (const item of getGameplayItems()) {
    if (typeof item.starterQty === 'number' && item.starterQty > 0) {
      starterGameplayItems.push(toInventoryItemFromGameplay(item, item.starterQty));
    }
  }

  return {
    equipped: {
      head: null,
      body: STARTER_LINEN_TUNIC,
      feet: null,
      hand: null,
      accessory: null,
      bag: STARTER_TRAVEL_BAG,
    },
    bagItems: ensureBagItemsPlacedInPockets([...PILOT_SAMPLE_BAG_ITEMS, ...starterGameplayItems]),
  };
}

const STATIC_INVENTORY_ITEMS_BY_ID: ReadonlyMap<string, InventoryItemDefinition> = new Map(
  [STARTER_LINEN_TUNIC, STARTER_TRAVEL_BAG, ...PILOT_SAMPLE_BAG_ITEMS].map((item) => [
    item.id,
    item,
  ])
);

export function findInventoryItemById(id: string, qty = 1): InventoryItemDefinition | null {
  const gameplayDef = getGameplayItemById(id);
  if (gameplayDef) {
    return toInventoryItemFromGameplay(gameplayDef, qty);
  }
  const staticDef = STATIC_INVENTORY_ITEMS_BY_ID.get(id);
  if (!staticDef) return null;
  if (staticDef.stackable) {
    const maxStack = getItemMaxStack(staticDef);
    return { ...staticDef, maxStack, qty: Math.min(maxStack, Math.max(1, Math.floor(qty))) };
  }
  return staticDef;
}

export function getItemQty(item: InventoryItemDefinition): number {
  return typeof item.qty === 'number' && Number.isFinite(item.qty) && item.qty > 0
    ? Math.floor(item.qty)
    : 1;
}

export function countItemInBag(state: PlayerEquipmentState, itemId: string): number {
  let total = 0;
  for (const item of state.bagItems) {
    if (item.id === itemId) {
      total += getItemQty(item);
    }
  }
  return total;
}

export function getSeedsInBag(state: PlayerEquipmentState): readonly InventoryItemDefinition[] {
  return state.bagItems.filter((item) => item.category === 'seed' && Boolean(item.cropProfile));
}

export function getBagItemsByPocket(
  state: PlayerEquipmentState,
  pocketId: BagPocketId
): { item: InventoryItemDefinition; bagIndex: number }[] {
  const placedAll = ensureBagItemsPlacedInPockets(state.bagItems);
  const result: { item: InventoryItemDefinition; bagIndex: number }[] = [];
  for (let i = 0; i < placedAll.length; i += 1) {
    const item = placedAll[i];
    if (resolveItemBagPocket(item) === pocketId) {
      result.push({ item, bagIndex: i });
    }
  }
  return result;
}

export function addItemToBag(
  state: PlayerEquipmentState,
  itemId: string,
  qty = 1,
  preferredPos?: { x: number; y: number }
): {
  state: PlayerEquipmentState;
  added: number;
  overflow: number;
  pocket?: BagPocketId;
  message?: string;
} {
  const template = findInventoryItemById(itemId, 1);
  if (!template) {
    return { state, added: 0, overflow: qty, message: `Ítem desconocido: ${itemId}` };
  }
  const wanted = Math.max(1, Math.floor(qty));
  const pocketId = resolveItemBagPocket(template);
  const pocketSpec = getBagPocketSpec(pocketId);
  const placedAll = ensureBagItemsPlacedInPockets(state.bagItems);

  const otherPocketItems: InventoryItemDefinition[] = [];
  const samePocketItems: InventoryItemDefinition[] = [];
  for (const item of placedAll) {
    if (resolveItemBagPocket(item) === pocketId) {
      samePocketItems.push(item);
    } else {
      otherPocketItems.push(item);
    }
  }

  const packed = packItemsIntoGrid(
    pocketSpec.cols,
    pocketSpec.rows,
    samePocketItems,
    template,
    wanted,
    preferredPos
  );

  if (packed.added === 0) {
    return {
      state,
      added: 0,
      overflow: wanted,
      pocket: pocketId,
      message: `Sin espacio en «${pocketSpec.label}» (${pocketSpec.cols}×${pocketSpec.rows}). Guardá ítems en el cofre.`,
    };
  }

  return {
    state: {
      ...state,
      bagItems: [...otherPocketItems, ...packed.items],
    },
    added: packed.added,
    overflow: packed.overflow,
    pocket: pocketId,
    ...(packed.overflow > 0
      ? {
          message: `«${pocketSpec.label}» sin espacio: solo se guardaron ${packed.added} de ${wanted}.`,
        }
      : {}),
  };
}

export function moveBagItemInPocket(
  state: PlayerEquipmentState,
  bagIndex: number,
  targetX: number,
  targetY: number
): { state: PlayerEquipmentState; moved: boolean; merged: boolean } {
  const placedAll = ensureBagItemsPlacedInPockets(state.bagItems);
  if (bagIndex < 0 || bagIndex >= placedAll.length) {
    return { state, moved: false, merged: false };
  }

  const targetItem = placedAll[bagIndex];
  const pocketId = resolveItemBagPocket(targetItem);
  const pocketSpec = getBagPocketSpec(pocketId);

  const otherPocketItems: InventoryItemDefinition[] = [];
  const samePocketItems: InventoryItemDefinition[] = [];
  let localIndex = -1;
  for (let i = 0; i < placedAll.length; i += 1) {
    const it = placedAll[i];
    if (resolveItemBagPocket(it) === pocketId) {
      if (i === bagIndex) localIndex = samePocketItems.length;
      samePocketItems.push(it);
    } else {
      otherPocketItems.push(it);
    }
  }

  if (localIndex < 0) return { state, moved: false, merged: false };
  const res = moveOrMergeItemInGrid(
    pocketSpec.cols,
    pocketSpec.rows,
    samePocketItems,
    localIndex,
    targetX,
    targetY
  );
  if (!res.moved) {
    return { state, moved: false, merged: false };
  }

  return {
    state: {
      ...state,
      bagItems: [...otherPocketItems, ...res.items],
    },
    moved: true,
    merged: res.merged,
  };
}

export function consumeItemFromBag(
  state: PlayerEquipmentState,
  itemId: string,
  qty = 1
): { state: PlayerEquipmentState; consumed: boolean } {
  const needed = Math.max(1, Math.floor(qty));
  if (countItemInBag(state, itemId) < needed) {
    return { state, consumed: false };
  }

  let left = needed;
  const nextBag: InventoryItemDefinition[] = [];
  for (const item of state.bagItems) {
    if (item.id !== itemId || left <= 0) {
      nextBag.push(item);
      continue;
    }
    const cur = getItemQty(item);
    if (cur <= left) {
      left -= cur;
      // Se elimina el stack completo
    } else {
      nextBag.push({ ...item, qty: cur - left });
      left = 0;
    }
  }

  return {
    state: {
      ...state,
      bagItems: nextBag,
    },
    consumed: true,
  };
}

export function refreshEquipmentDefinitionsFromCatalog(
  state: PlayerEquipmentState
): PlayerEquipmentState {
  const nextEquipped = { ...state.equipped } as Record<
    EquipmentSlotId,
    InventoryItemDefinition | null
  >;
  for (const slot of EQUIPMENT_SLOTS) {
    const cur = state.equipped[slot.id];
    if (!cur) continue;
    const fresh = findInventoryItemById(cur.id, getItemQty(cur));
    if (fresh) {
      nextEquipped[slot.id] = fresh;
    }
  }

  const nextBag = state.bagItems.map((item) => {
    const fresh = findInventoryItemById(item.id, getItemQty(item));
    if (!fresh) return item;
    return {
      ...fresh,
      ...(typeof item.gridX === 'number' ? { gridX: item.gridX } : {}),
      ...(typeof item.gridY === 'number' ? { gridY: item.gridY } : {}),
    };
  });

  return {
    equipped: nextEquipped,
    bagItems: ensureBagItemsPlacedInPockets(nextBag),
  };
}

export function getBagCapacity(state: PlayerEquipmentState): number {
  return state.equipped.bag?.bagCapacity ?? TOTAL_BAG_GRID_CELLS;
}

export function equipItemFromBag(
  state: PlayerEquipmentState,
  bagIndex: number
): { state: PlayerEquipmentState; changed: boolean; message?: string } {
  if (bagIndex < 0 || bagIndex >= state.bagItems.length) {
    return { state, changed: false };
  }

  const item = state.bagItems[bagIndex];
  if (item.category !== 'equipment' || !item.slot) {
    return {
      state,
      changed: false,
      message: `"${item.name}" no es equipable (objeto de bolsa).`,
    };
  }

  const slot = item.slot;
  const previous = state.equipped[slot];
  const nextBag = [...state.bagItems];
  nextBag.splice(bagIndex, 1);
  if (previous) {
    nextBag.splice(bagIndex, 0, { ...previous, gridX: undefined, gridY: undefined });
  }

  return {
    state: {
      equipped: {
        ...state.equipped,
        [slot]: item,
      },
      bagItems: ensureBagItemsPlacedInPockets(nextBag),
    },
    changed: true,
    message: `Equipado: ${item.name}`,
  };
}

export function unequipSlotToBag(
  state: PlayerEquipmentState,
  slot: EquipmentSlotId
): { state: PlayerEquipmentState; changed: boolean; message?: string } {
  const current = state.equipped[slot];
  if (!current) {
    return { state, changed: false };
  }
  if (current.locked) {
    return {
      state,
      changed: false,
      message: `"${current.name}" no se puede quitar sin reemplazarla por otra bolsa.`,
    };
  }
  const pocketId = resolveItemBagPocket(current);
  const pocketSpec = getBagPocketSpec(pocketId);
  const samePocket = ensureBagItemsPlacedInPockets(state.bagItems).filter(
    (it) => resolveItemBagPocket(it) === pocketId
  );
  const { w, h } = getItemGridSize(current);
  const spot = findFirstFreeSpotInGrid(pocketSpec.cols, pocketSpec.rows, samePocket, w, h);
  if (!spot) {
    return {
      state,
      changed: false,
      message: `No hay espacio libre en «${pocketSpec.label}» para guardar ${current.name}.`,
    };
  }

  return {
    state: {
      equipped: {
        ...state.equipped,
        [slot]: null,
      },
      bagItems: [...state.bagItems, { ...current, gridX: spot.x, gridY: spot.y }],
    },
    changed: true,
    message: `Guardado en «${pocketSpec.shortLabel}»: ${current.name}`,
  };
}

/**
 * Calcula los 8 atributos efectivos combinando los stats base (`0..10`) con los
 * modificadores del equipamiento (con tope positivo extra de `+5` por atributo).
 */
export function computeEffectiveStats(
  baseStats: CharacterStats,
  equipment: PlayerEquipmentState
): Record<CharacterStatKey, EffectiveStatBreakdown> {
  const rawBonuses: Record<CharacterStatKey, number> = {
    fuerza: 0,
    agilidad: 0,
    inteligencia: 0,
    resistencia: 0,
    destreza: 0,
    carisma: 0,
    suerte: 0,
    energia: 0,
  };

  for (const slot of EQUIPMENT_SLOTS) {
    const item = equipment.equipped[slot.id];
    if (!item?.statModifiers) continue;
    for (const meta of CHARACTER_STAT_LIST) {
      const delta = item.statModifiers[meta.key];
      if (typeof delta === 'number' && Number.isFinite(delta)) {
        rawBonuses[meta.key] += delta;
      }
    }
  }

  const result = {} as Record<CharacterStatKey, EffectiveStatBreakdown>;

  for (const meta of CHARACTER_STAT_LIST) {
    const base = Math.max(0, Math.min(NATURAL_STAT_MAX, baseStats[meta.key]));
    const rawBonus = rawBonuses[meta.key];
    const cappedBonus = Math.min(EQUIPMENT_EXTRA_STAT_MAX, rawBonus);
    const total = Math.max(0, Math.min(TOTAL_STAT_DISPLAY_MAX, base + cappedBonus));
    const naturalPortion = Math.min(NATURAL_STAT_MAX, total);
    const overflowPortion = Math.max(0, total - NATURAL_STAT_MAX);

    result[meta.key] = {
      key: meta.key,
      base,
      rawBonus,
      bonus: cappedBonus,
      total,
      naturalPortion,
      overflowPortion,
    };
  }

  return result;
}

/**
 * Traduce los atributos efectivos actuales en una vista técnica preliminar de bonus
 * por actividad (fórmulas orientativas sujetas a balanceo en etapas posteriores).
 */
export function computeActivityBonuses(
  effective: Readonly<Record<CharacterStatKey, EffectiveStatBreakdown>>
): readonly ActivityBonusGroup[] {
  const f = effective.fuerza;
  const a = effective.agilidad;
  const i = effective.inteligencia;
  const r = effective.resistencia;
  const d = effective.destreza;
  const c = effective.carisma;
  const s = effective.suerte;
  const e = effective.energia;

  return [
    {
      id: 'exploration',
      title: 'Exploración y Movimiento',
      icon: '🧭',
      items: [
        {
          id: 'move-speed',
          label: 'Velocidad de movimiento',
          statKey: 'agilidad',
          statShortLabel: 'AGI',
          valueText: `+${a.total * 2}%`,
          detail: 'Incremento orientativo al caminar y correr por el valle (+2% por punto de AGI).',
          isBoosted: a.bonus > 0,
        },
        {
          id: 'sprint-efficiency',
          label: 'Eficiencia al explorar',
          statKey: 'agilidad',
          statShortLabel: 'AGI',
          valueText: `-${a.total * 3}% coste`,
          detail: 'Reduce el cansancio acumulado al desplazarse largas distancias.',
          isBoosted: a.bonus > 0,
        },
      ],
    },
    {
      id: 'farming',
      title: 'Granja, Pesca y Recolección',
      icon: '🌾',
      items: [
        {
          id: 'farm-speed',
          label: 'Velocidad agrícola y artesanía',
          statKey: 'destreza',
          statShortLabel: 'DES',
          valueText: `+${d.total * 4}%`,
          detail: 'Acelera siembra, riego, cosecha y mejora precisión en pesca y talleres.',
          isBoosted: d.bonus > 0,
        },
        {
          id: 'gather-power',
          label: 'Eficacia al talar y minar',
          statKey: 'fuerza',
          statShortLabel: 'FUE',
          valueText: `+${f.total * 5}%`,
          detail: 'Aumenta el rendimiento al cortar madera, picar piedra y cargar recursos.',
          isBoosted: f.bonus > 0,
        },
      ],
    },
    {
      id: 'magic',
      title: 'Magia y Alquimia',
      icon: '✨',
      items: [
        {
          id: 'magic-power',
          label: 'Potencia mágica',
          statKey: 'inteligencia',
          statShortLabel: 'INT',
          valueText: `+${i.total * 5}%`,
          detail: 'Potencia hechizos, encantamientos y recetas alquímicas complejas.',
          isBoosted: i.bonus > 0,
        },
        {
          id: 'mana-pool',
          label: 'Reserva de maná',
          statKey: 'inteligencia',
          statShortLabel: 'INT',
          valueText: `${20 + i.total * 10} MP`,
          detail: 'Capacidad mágica disponible antes de descansar o tomar pociones.',
          isBoosted: i.bonus > 0,
        },
      ],
    },
    {
      id: 'survival',
      title: 'Combate y Supervivencia',
      icon: '🛡️',
      items: [
        {
          id: 'max-health',
          label: 'Salud y aguante físico',
          statKey: 'resistencia',
          statShortLabel: 'RES',
          valueText: `${80 + r.total * 15} HP`,
          detail: 'Puntos de vida y defensa base durante jornadas exigentes.',
          isBoosted: r.bonus > 0,
        },
        {
          id: 'melee-bonus',
          label: 'Daño cuerpo a cuerpo',
          statKey: 'fuerza',
          statShortLabel: 'FUE',
          valueText: `+${f.total * 4}%`,
          detail: 'Bonificación en combate cercano con herramientas o armas.',
          isBoosted: f.bonus > 0,
        },
      ],
    },
    {
      id: 'social',
      title: 'Comercio, Fortuna y Jornada',
      icon: '🪙',
      items: [
        {
          id: 'trade-bonus',
          label: 'Mejora de precios con NPCs',
          statKey: 'carisma',
          statShortLabel: 'CAR',
          valueText: `+${c.total * 3}%`,
          detail: 'Descuentos al comprar y mejores ganancias al vender en tiendas.',
          isBoosted: c.bonus > 0,
        },
        {
          id: 'luck-bonus',
          label: 'Hallazgos raros y críticos',
          statKey: 'suerte',
          statShortLabel: 'SUE',
          valueText: `+${s.total * 2}%`,
          detail: 'Mayor probabilidad de encontrar ítems poco comunes o lograr críticos.',
          isBoosted: s.bonus > 0,
        },
        {
          id: 'daily-energy',
          label: 'Energía diaria máxima',
          statKey: 'energia',
          statShortLabel: 'ENE',
          valueText: `${60 + e.total * 15} EN`,
          detail: 'Cantidad total de acciones diarias antes de descansar o comer.',
          isBoosted: e.bonus > 0,
        },
      ],
    },
  ];
}

export function formatItemModifiersSummary(
  modifiers?: Readonly<Partial<Record<CharacterStatKey, number>>>
): string {
  if (!modifiers) return 'Sin modificadores de atributo';
  const parts: string[] = [];
  for (const meta of CHARACTER_STAT_LIST) {
    const val = modifiers[meta.key];
    if (typeof val === 'number' && val !== 0) {
      parts.push(`${val > 0 ? '+' : ''}${val} ${meta.shortLabel}`);
    }
  }
  return parts.length > 0 ? parts.join(' · ') : 'Sin modificadores de atributo';
}
