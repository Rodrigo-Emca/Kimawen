import type { AssetDefinition } from '../../assets/library/types';
import {
  getItemQty,
  getSeedsInBag,
  type PlayerEquipmentState,
} from '../characters/equipment';
import {
  computeHitsToHarvest,
  formatDurationShort,
  getObjectCurrentHp,
  getObjectInteractivityConfig,
  inspectFarmPlot,
  makeFarmPlotKey,
  resolveHarvestTool,
  type FarmPlotRuntimeState,
  type ObjectRuntimeHealth,
} from '../gameplay';
import type { PlacedObject } from '../map-editor';

export type ObjectActionKind =
  | 'walk-here'
  | 'harvest'
  | 'plant-seed'
  | 'water-crop'
  | 'harvest-crop'
  | 'clear-crop'
  | 'inspect'
  | 'placeholder';

export interface ObjectInteractionAction {
  id: string;
  label: string;
  icon: string;
  kind: ObjectActionKind;
  /** Payload contextual (ej. `seedItemId` al plantar). */
  payload?: string;
  /** Acción destacada como principal en el menú contextual. */
  primary?: boolean;
  disabled?: boolean;
  /** Mensaje informativo (usado en `inspect` o acciones futuras). */
  placeholderMessage?: string;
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

    // Parcela vacía: listar semillas disponibles en la bolsa del jugador
    const seeds = context.equipment ? getSeedsInBag(context.equipment) : [];
    const actions: ObjectInteractionAction[] = [];

    if (config.farmPlot.allowSeeds) {
      if (seeds.length > 0) {
        for (let i = 0; i < seeds.length; i += 1) {
          const seed = seeds[i];
          const qty = getItemQty(seed);
          actions.push({
            id: `plant-seed:${seed.id}`,
            label: `Plantar ${seed.name} (×${qty})`,
            icon: seed.icon,
            kind: 'plant-seed',
            payload: seed.id,
            primary: i === 0,
          });
        }
      } else {
        actions.push({
          id: 'no-seeds',
          label: 'Sin semillas en la bolsa',
          icon: '🌱',
          kind: 'placeholder',
          disabled: true,
          placeholderMessage: 'No tenés semillas en tu bolsa para plantar en esta parcela.',
        });
      }
    }

    actions.push(walkAction);

    return {
      object,
      asset,
      title: asset.name,
      subtitle: '🌱 Tierra fértil lista para sembrar',
      icon: config.actionIcon || '🌱',
      actions,
    };
  }

  // ── 2. Objeto recolectable / talable con vida en PS ───────────────────────
  if (config?.mode === 'harvestable' && config.maxHp > 0) {
    const hp = context.healthMap
      ? getObjectCurrentHp(context.healthMap, object.uid, config)
      : { currentHp: Math.round(config.maxHp), maxHp: Math.round(config.maxHp) };

    const resolvedTool = context.equipment
      ? resolveHarvestTool(context.equipment, config)
      : null;

    let subtitle = `❤️ ${hp.currentHp}/${hp.maxHp} PS`;
    if (resolvedTool) {
      if (resolvedTool.ok) {
        const hits = computeHitsToHarvest(hp.currentHp, resolvedTool.attackDamage) ?? 1;
        const toolName = resolvedTool.toolItem?.name ?? 'a mano';
        subtitle = `❤️ ${hp.currentHp}/${hp.maxHp} PS · ${hits} ${hits === 1 ? 'golpe' : 'golpes'} (${resolvedTool.attackDamage} PS · ${toolName})`;
      } else {
        subtitle = `❤️ ${hp.currentHp}/${hp.maxHp} PS · ${resolvedTool.reason}`;
      }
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
        placeholderMessage:
          config.inspectText || `Observas «${asset.name}» (${hp.currentHp}/${hp.maxHp} PS).`,
      },
    ];

    return {
      object,
      asset,
      title: asset.name,
      subtitle,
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
