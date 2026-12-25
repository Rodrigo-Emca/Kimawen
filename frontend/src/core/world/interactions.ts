import { getAssetById } from '../../assets/library/catalog';
import type { AssetDefinition } from '../../assets/library/types';
import {
  getItemQty,
  getSeedsInBag,
  type PlayerEquipmentState,
} from '../characters/equipment';
import {
  DEFAULT_CHEST_GRID_COLS,
  DEFAULT_CHEST_GRID_ROWS,
  countChestTotalItems,
  countChestUsedCells,
  formatDurationShort,
  formatRarityStars,
  getChestTotalCells,
  getObjectInteractivityConfig,
  getRarityLabel,
  inspectFarmPlot,
  inspectRegrowingObject,
  makeFarmPlotKey,
  resolveChestStorageId,
  resolveHarvestTool,
  type ChestStorageState,
  type FarmPlotRuntimeState,
  type ObjectRuntimeHealth,
  type RegrowingObjectRuntimeState,
} from '../gameplay';
import type { PlacedObject } from '../map-editor';

export type ObjectActionKind =
  | 'walk-here'
  | 'harvest'
  | 'open-storage'
  | 'open-submenu'
  | 'plant-seed'
  | 'water-crop'
  | 'harvest-crop'
  | 'clear-crop'
  | 'inspect'
  | 'placeholder';

export interface ObjectInteractionSubmenu {
  title: string;
  icon: string;
  subtitle?: string;
  actions: ObjectInteractionAction[];
}

export interface ObjectInteractionAction {
  id: string;
  label: string;
  icon: string;
  kind: ObjectActionKind;
  /** Etiqueta compacta auxiliar (ej. cantidad disponible `×4`). */
  badge?: string;
  /** Texto descriptivo al pasar el puntero sobre el casillero. */
  tooltip?: string;
  /** Payload contextual (ej. `seedItemId` al plantar). */
  payload?: string;
  /** Acción destacada como principal en el menú contextual. */
  primary?: boolean;
  disabled?: boolean;
  /** Mensaje informativo (usado en `inspect` o acciones futuras). */
  placeholderMessage?: string;
  /** Submenú radial que se despliega en el mismo anillo al elegir esta opción (ej. Sembrar -> Semillas). */
  submenu?: ObjectInteractionSubmenu;
}

export interface ObjectInteractionMenu {
  object: PlacedObject;
  asset: AssetDefinition;
  title: string;
  subtitle?: string;
  icon: string;
  actions: ObjectInteractionAction[];
}

export interface ObjectInteractionContext {
  equipment?: PlayerEquipmentState;
  healthMap?: ReadonlyMap<string, ObjectRuntimeHealth>;
  farmPlots?: ReadonlyMap<string, FarmPlotRuntimeState>;
  regrowingNodes?: ReadonlyMap<string, RegrowingObjectRuntimeState>;
  chests?: ReadonlyMap<string, ChestStorageState>;
  nowMs?: number;
}

/**
 * Props puramente decorativos o de paso directo (puentes, hierbas, juncos, estacas)
 * salvo que se les haya configurado interactividad explícita en `gameplay-data.json`.
 */
const PASS_THROUGH_ASSET_IDS = new Set<string>([
  'bridge-wood',
  'plant-wildflowers',
  'plant-reeds',
  'struct-plot-stake',
]);

export function isInteractiveWorldAsset(asset: AssetDefinition): boolean {
  if (asset.kind !== 'prop') return false;
  const customConfig = getObjectInteractivityConfig(asset.id);
  if (customConfig) {
    return customConfig.mode !== 'none';
  }
  return !PASS_THROUGH_ASSET_IDS.has(asset.id);
}

/**
 * Construye las opciones contextuales estilo Los Sims para cualquier objeto clicado del mundo.
 * Lee primero la configuración viva de interactividad (`gameplay-data.json`, editable desde `#dev-interactions`)
 * para habilitar tala/recolección por PS y ciclo completo de granja (sembrar, regar, cosechar).
 */
export function buildObjectInteractionMenu(
  asset: AssetDefinition,
  object: PlacedObject,
  context: ObjectInteractionContext = {}
): ObjectInteractionMenu {
  const walkAction: ObjectInteractionAction = {
    id: 'walk-here',
    label: 'Ir aquí',
    icon: '👣',
    kind: 'walk-here',
  };

  const config = getObjectInteractivityConfig(asset.id);

  // ── 0. Árbol talado en proceso de regeneración (Tocón → Brote → Adulto) ──
  const regrowing = context.regrowingNodes?.get(object.uid);
  if (regrowing) {
    const nowMs = context.nowMs ?? Date.now();
    const regrowInfo = inspectRegrowingObject(regrowing, nowMs);
    const originalAsset = getAssetById(regrowing.originalAssetId);
    const originalConfig = getObjectInteractivityConfig(regrowing.originalAssetId);
    const originalName = originalAsset?.name ?? 'Árbol';
    const stars = originalConfig?.rarityTier
      ? `${formatRarityStars(originalConfig.rarityTier)} · `
      : '';

    if (regrowInfo.stage === 'sapling') {
      return {
        object,
        asset,
        title: `Brote de ${originalName}`,
        subtitle: `🌱 ${stars}Este árbol aún está creciendo. Dale tiempo.`,
        icon: '🌱',
        actions: [
          {
            id: 'inspect-sapling',
            label: 'Observar brote',
            icon: '🌱',
            kind: 'inspect',
            primary: true,
            placeholderMessage: 'Este árbol aún está creciendo. Dale tiempo.',
          },
          walkAction,
        ],
      };
    }

    return {
      object,
      asset,
      title: `Tocón de ${originalName}`,
      subtitle: `🪵 ${stars}Árbol talado · Pronto brotará de nuevo`,
      icon: '🪵',
      actions: [
        {
          id: 'inspect-regrowing-stump',
          label: 'Observar',
          icon: '👁',
          kind: 'inspect',
          primary: true,
          placeholderMessage: regrowInfo.playerMessage,
        },
        walkAction,
      ],
    };
  }

  // ── 1. Parcela de huerta fértil (sembrar / regar / cosechar) ──────────────
  if (config?.mode === 'farm-plot' && config.farmPlot?.fertile) {
    const plotKey = makeFarmPlotKey(object.x, object.y);
    const existingPlot = context.farmPlots?.get(plotKey);
    const nowMs = context.nowMs ?? Date.now();

    if (existingPlot) {
      const info = inspectFarmPlot(existingPlot, nowMs);
      const cropName = info.harvestItem?.name ?? info.seedItem?.name ?? 'Cultivo';
      const cropIcon = info.harvestItem?.icon ?? info.seedItem?.icon ?? '🌱';

      let subtitle = `${info.stageLabel} · ${info.progressPercent}%`;
      if (info.stage === 'mature') {
        subtitle = `✨ ¡Listo para cosechar! (${cropName})`;
      } else if (info.needsWater) {
        subtitle = `${info.stageLabel} (${info.progressPercent}%) · 💧 Necesita riego`;
      } else {
        const nextMilestone =
          info.stage === 'seed'
            ? `Brote en ${formatDurationShort(info.secondsToSprout)}`
            : `Fruto en ${formatDurationShort(info.secondsToHarvest)}`;
        subtitle = `${info.stageLabel} (${info.progressPercent}%) · 💧 Húmeda ${formatDurationShort(info.waterRemainingSec)} · ${nextMilestone}`;
      }

      const actions: ObjectInteractionAction[] = [];
      if (info.stage === 'mature') {
        actions.push({
          id: 'harvest-crop',
          label: `Cosechar ${cropName}`,
          icon: '🧺',
          kind: 'harvest-crop',
          primary: true,
        });
      } else if (info.needsWater) {
        actions.push({
          id: 'water-crop',
          label: 'Regar cultivo',
          icon: '💧',
          kind: 'water-crop',
          primary: true,
        });
      } else {
        actions.push({
          id: 'water-crop-refresh',
          label: 'Refrescar riego',
          icon: '💧',
          kind: 'water-crop',
        });
      }

      actions.push(walkAction);
      actions.push({
        id: 'clear-crop',
        label: 'Arrancar cultivo',
        icon: '🗑',
        kind: 'clear-crop',
      });

      return {
        object,
        asset,
        title: `${cropName} (Huerta)`,
        subtitle,
        icon: cropIcon,
        actions,
      };
    }

    // Parcela vacía: ofrecer acción «Sembrar» que abre el submenú radial con las semillas de la bolsa
    const seeds = context.equipment ? getSeedsInBag(context.equipment) : [];
    const actions: ObjectInteractionAction[] = [];

    if (config.farmPlot.allowSeeds) {
      if (seeds.length > 0) {
        const seedActions: ObjectInteractionAction[] = seeds.map((seed, index) => {
          const qty = getItemQty(seed);
          const shortSeedName = seed.name.replace(/^Semillas\s+de\s+/i, '').trim() || seed.name;
          return {
            id: `plant-seed:${seed.id}`,
            label: shortSeedName,
            badge: `×${qty}`,
            tooltip: `Sembrar ${seed.name} (×${qty})`,
            icon: seed.icon,
            kind: 'plant-seed',
            payload: seed.id,
            primary: index === 0,
          };
        });

        actions.push({
          id: 'open-plant-seeds',
          label: 'Sembrar',
          tooltip: 'Elegir una semilla de tu bolsa para sembrar',
          icon: '🌱',
          kind: 'open-submenu',
          primary: true,
          submenu: {
            title: 'Sembrar semilla',
            icon: '🌱',
            subtitle: 'Elegí una semilla de tu bolsa',
            actions: seedActions,
          },
        });
      } else {
        actions.push({
          id: 'no-seeds',
          label: 'Sembrar',
          tooltip: 'No tenés semillas en tu bolsa',
          icon: '🌱',
          kind: 'placeholder',
          disabled: true,
          placeholderMessage: 'No tenés semillas en tu bolsa para plantar en esta parcela.',
        });
      }
    }

    actions.push(walkAction);
    actions.push({
      id: 'inspect-farm-plot',
      label: 'Observar',
      icon: '👁',
      kind: 'inspect',
      placeholderMessage: config.inspectText || 'Tierra fértil recién arada, lista para sembrar.',
    });

    return {
      object,
      asset,
      title: asset.name,
      subtitle: '🌱 Tierra fértil lista para sembrar',
      icon: config.actionIcon || '🌱',
      actions,
    };
  }

  // ── 1b. Cofre / almacenamiento persistente ──────────────────────────────
  if (config?.mode === 'storage' || asset.id === 'struct-chest-wood-mossy') {
    const storageId = resolveChestStorageId(object.uid, asset.id);
    const chestState = context.chests?.get(storageId);
    const cols = chestState?.gridCols ?? config?.storage?.gridCols ?? DEFAULT_CHEST_GRID_COLS;
    const rows = chestState?.gridRows ?? config?.storage?.gridRows ?? DEFAULT_CHEST_GRID_ROWS;
    const totalCells = chestState ? getChestTotalCells(chestState) : cols * rows;
    const usedCells = chestState ? countChestUsedCells(chestState) : 0;
    const storedCount = chestState ? countChestTotalItems(chestState) : 0;
    const chestTitle = chestState?.label || config?.storage?.defaultLabel || asset.name;
    const subtitle =
      storedCount > 0
        ? `📦 ${storedCount} ítems · ${usedCells}/${totalCells} casilleros`
        : `📦 Vacío · Cuadrícula ${cols}×${rows}`;

    return {
      object,
      asset,
      title: chestTitle,
      subtitle,
      icon: config?.actionIcon || '📦',
      actions: [
        {
          id: 'open-storage-chest',
          label: config?.actionLabel || 'Abrir cofre',
          tooltip: 'Acercarte frente al cofre para abrirlo junto a tu mochila',
          icon: config?.actionIcon || '📦',
          kind: 'open-storage',
          payload: storageId,
          primary: true,
        },
        walkAction,
        {
          id: 'inspect-storage-chest',
          label: 'Observar',
          icon: '👁',
          kind: 'inspect',
          placeholderMessage:
            config?.inspectText ||
            `Un cofre de madera con cuadrícula de ${cols}×${rows} casilleros.`,
        },
      ],
    };
  }

  // ── 2. Objeto recolectable / talable (in-game inmersivo, sin exponer PS/daño) ─
  if (config?.mode === 'harvestable' && config.maxHp > 0) {
    const resolvedTool = context.equipment
      ? resolveHarvestTool(context.equipment, config)
      : null;

    const rarityPrefix = config.rarityTier
      ? `${formatRarityStars(config.rarityTier)} · ${getRarityLabel(config.rarityTier)}`
      : '';
    let subtitle: string | undefined = rarityPrefix || undefined;
    if (resolvedTool && !resolvedTool.ok && resolvedTool.reason) {
      subtitle = rarityPrefix
        ? `${rarityPrefix} · ${resolvedTool.reason}`
        : resolvedTool.reason;
    }

    const actions: ObjectInteractionAction[] = [
      {
        id: 'harvest-object',
        label: config.actionLabel || 'Recolectar',
        icon: config.actionIcon || '🪓',
        kind: 'harvest',
        primary: true,
      },
      walkAction,
      {
        id: 'inspect-object',
        label: 'Observar',
        icon: '👁',
        kind: 'inspect',
        placeholderMessage: config.inspectText || `Observas «${asset.name}».`,
      },
    ];

    return {
      object,
      asset,
      title: asset.name,
      ...(subtitle ? { subtitle } : {}),
      icon: config.actionIcon || '✦',
      actions,
    };
  }

  // ── 3. Objeto solo inspeccionable configurado en gameplay-data.json ───────
  if (config?.mode === 'inspect') {
    return {
      object,
      asset,
      title: asset.name,
      icon: config.actionIcon || '👁',
      actions: [
        walkAction,
        {
          id: 'inspect-configured',
          label: config.actionLabel || 'Observar',
          icon: config.actionIcon || '👁',
          kind: 'inspect',
          placeholderMessage: config.inspectText || `Observas «${asset.name}».`,
        },
      ],
    };
  }

  // ── 4. Respaldo para estructuras y props aún sin mecánica dedicada ────────
  if (asset.id.startsWith('struct-cabin')) {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🏡',
      actions: [
        walkAction,
        {
          id: 'repair-cabin',
          label: 'Inspeccionar y reparar',
          icon: '🔨',
          kind: 'placeholder',
          placeholderMessage: 'Pronto podrás restaurar tu cabaña con madera y piedra del valle.',
        },
        {
          id: 'rest-cabin',
          label: 'Descansar',
          icon: '🕯',
          kind: 'placeholder',
          placeholderMessage: 'Cuando repares la cabaña podrás descansar y guardar tu diario aquí.',
        },
      ],
    };
  }

  if (asset.id === 'struct-tree-refuge-abandoned' || asset.id === 'struct-tree-refuge-repaired') {
    const repaired = asset.id === 'struct-tree-refuge-repaired';
    return {
      object,
      asset,
      title: repaired ? 'Gran Árbol-Refugio' : 'Árbol-Refugio Ancestral',
      subtitle: repaired
        ? '🌳 Tu hogar acogedor en las alturas'
        : '🌿 Madera antigua asoma entre sus ramas',
      icon: '🌳',
      actions: [
        walkAction,
        {
          id: 'inspect-tree-refuge',
          label: 'Examinar la hendidura',
          icon: '👁',
          kind: 'inspect',
          primary: true,
          placeholderMessage: repaired
            ? 'La cálida luz del hogar brilla entre las ramas del Árbol-Refugio. Pronto podrás entrar al interior.'
            : 'Una antigua abertura orgánica entre las raíces lleva hacia plataformas y una casa abandonada en la copa. Pronto podrás explorarlo y restaurarlo.',
        },
        {
          id: 'rest-tree-refuge',
          label: 'Descansar',
          icon: '🕯',
          kind: 'placeholder',
          placeholderMessage: 'Pronto podrás descansar y organizar tu taller dentro del Árbol-Refugio.',
        },
      ],
    };
  }

  if (asset.id === 'prop-campfire') {
    return {
      object,
      asset,
      title: 'Fogata del Claro',
      subtitle: '🔥 Brasas cálidas bajo el Árbol-Refugio',
      icon: '🔥',
      actions: [
        walkAction,
        {
          id: 'warm-campfire',
          label: 'Descansar junto al fuego',
          icon: '✨',
          kind: 'inspect',
          primary: true,
          placeholderMessage:
            'El calor de las brasas reconforta el cuerpo. Pronto podrás cocinar recetas y recuperar Energía aquí.',
        },
      ],
    };
  }

  if (asset.id === 'bridge-wood-broken') {
    return {
      object,
      asset,
      title: 'Puente de Madera Roto',
      subtitle: '🪵 Bloquea el paso hacia el pueblo',
      icon: '🌉',
      actions: [
        walkAction,
        {
          id: 'inspect-broken-bridge',
          label: 'Examinar puente',
          icon: '🔨',
          kind: 'inspect',
          primary: true,
          placeholderMessage:
            'Los tablones centrales cedieron hace tiempo. Pronto podrás reunir madera, cuerda y piedras para repararlo y cruzar hacia la cabaña y el Pueblo Principal.',
        },
      ],
    };
  }

  if (asset.id === 'res-stump-axe') {
    return {
      object,
      asset,
      title: 'Tocón con Hacha',
      subtitle: '🪓 Una herramienta dejada hace tiempo',
      icon: '🪓',
      actions: [
        walkAction,
        {
          id: 'inspect-stump-axe',
          label: 'Examinar hacha',
          icon: '👁',
          kind: 'inspect',
          primary: true,
          placeholderMessage:
            'Un viejo hacha de leñador clavado en el tocón, listo para despejar troncos caídos y árboles del claro.',
        },
      ],
    };
  }

  if (asset.id === 'res-meteor-pebbles') {
    return {
      object,
      asset,
      title: 'Piedras del Cráter Estelar',
      subtitle: '✨ Tienen motas minerales tibias',
      icon: '☄',
      actions: [
        walkAction,
        {
          id: 'inspect-meteor',
          label: 'Observar',
          icon: '👁',
          kind: 'inspect',
          primary: true,
          placeholderMessage:
            'Pequeñas rocas oscuras con destellos dorados dejadas alrededor del cráter de caída.',
        },
      ],
    };
  }

  if (asset.id === 'prop-lantern-post') {
    return {
      object,
      asset,
      title: 'Farol de Sendero',
      subtitle: '🏮 Guía el camino hacia el valle',
      icon: '🏮',
      actions: [
        walkAction,
        {
          id: 'inspect-lantern',
          label: 'Observar',
          icon: '👁',
          kind: 'inspect',
          placeholderMessage:
            'Un farol artesanal ilumina suavemente el sendero de la orilla opuesta.',
        },
      ],
    };
  }

  if (asset.id === 'dock-fishing') {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🎣',
      actions: [
        walkAction,
        {
          id: 'fish-dock',
          label: 'Pescar',
          icon: '🐟',
          kind: 'placeholder',
          placeholderMessage: 'Pesca en el estanque · Próximamente podrás lanzar la caña desde este muelle.',
        },
      ],
    };
  }

  if (asset.id === 'dock-trade') {
    return {
      object,
      asset,
      title: asset.name,
      icon: '⚓',
      actions: [
        walkAction,
        {
          id: 'trade-dock',
          label: 'Comerciar',
          icon: '📦',
          kind: 'placeholder',
          placeholderMessage: 'Plataforma de carga · Próximamente podrás enviar y recibir mercancías.',
        },
      ],
    };
  }

  if (asset.id === 'res-crate-wood') {
    return {
      object,
      asset,
      title: asset.name,
      icon: '📦',
      actions: [
        walkAction,
        {
          id: 'open-crate',
          label: 'Revisar cajón',
          icon: '🔍',
          kind: 'placeholder',
          placeholderMessage: 'Almacenamiento en cajones · Próximamente conectado a tu inventario.',
        },
      ],
    };
  }

  if (asset.id.startsWith('struct-fence')) {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🪵',
      actions: [
        walkAction,
        {
          id: 'fence-action',
          label: asset.id === 'struct-fence-broken' ? 'Reparar cerca' : 'Examinar cerca',
          icon: asset.id === 'struct-fence-broken' ? '🔨' : '👁',
          kind: 'placeholder',
          placeholderMessage:
            asset.id === 'struct-fence-broken'
              ? 'Reparación de cercas · Próximamente con madera recolectada.'
              : 'Una cerca de madera firme rodeando el terreno.',
        },
      ],
    };
  }

  return {
    object,
    asset,
    title: asset.name,
    icon: '✦',
    actions: [
      walkAction,
      {
        id: 'inspect-generic',
        label: 'Observar',
        icon: '👁',
        kind: 'inspect',
        placeholderMessage: `Observas «${asset.name}».`,
      },
    ],
  };
}
