import type { AssetDefinition } from '../../assets/library/types';
import type { PlacedObject } from '../map-editor';

export type ObjectActionKind = 'walk-here' | 'placeholder';

export interface ObjectInteractionAction {
  id: string;
  label: string;
  icon: string;
  kind: ObjectActionKind;
  /** Mensaje amigable temporal mientras se implementan las mecánicas de recolección/granja. */
  placeholderMessage?: string;
}

export interface ObjectInteractionMenu {
  object: PlacedObject;
  asset: AssetDefinition;
  title: string;
  icon: string;
  actions: ObjectInteractionAction[];
}

/**
 * Props puramente decorativos o de paso directo (puentes, hierbas, juncos, estacas)
 * donde un clic izquierdo debe hacer caminar al personaje en lugar de abrir un menú.
 */
const PASS_THROUGH_ASSET_IDS = new Set<string>([
  'bridge-wood',
  'plant-wildflowers',
  'plant-reeds',
  'struct-plot-stake',
]);

export function isInteractiveWorldAsset(asset: AssetDefinition): boolean {
  if (asset.kind !== 'prop') return false;
  return !PASS_THROUGH_ASSET_IDS.has(asset.id);
}

/**
 * Construye las opciones contextuales estilo Los Sims para cualquier objeto clicado del mundo.
 * Incluye siempre «Ir aquí» (caminata automática hasta el borde accesible del objeto)
 * y acciones temáticas preparadas para futuras mecánicas (talar, pescar, sembrar, reparar, etc.).
 */
export function buildObjectInteractionMenu(
  asset: AssetDefinition,
  object: PlacedObject
): ObjectInteractionMenu {
  const walkAction: ObjectInteractionAction = {
    id: 'walk-here',
    label: 'Ir aquí',
    icon: '👣',
    kind: 'walk-here',
  };

  if (asset.category === 'arboles') {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🌲',
      actions: [
        walkAction,
        {
          id: 'chop-tree',
          label: 'Talar',
          icon: '🪓',
          kind: 'placeholder',
          placeholderMessage: `Talar «${asset.name}» · Próximamente podrás recolectar madera`,
        },
        {
          id: 'inspect',
          label: 'Observar',
          icon: '👁',
          kind: 'placeholder',
          placeholderMessage: `Un robusto ${asset.name.toLowerCase()} bañado por la luz del atardecer.`,
        },
      ],
    };
  }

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

  if (asset.id === 'terrain-soil-tilled' || asset.isCrop) {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🌱',
      actions: [
        walkAction,
        {
          id: 'tend-farm',
          label: asset.isCrop ? 'Cuidar cultivo' : 'Sembrar semillas',
          icon: '🌾',
          kind: 'placeholder',
          placeholderMessage: 'La mecánica de siembra y riego de la huerta llegará en el siguiente paso (T-005).',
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

  if (asset.id === 'res-rock-mossy') {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🪨',
      actions: [
        walkAction,
        {
          id: 'mine-rock',
          label: 'Picar piedra',
          icon: '⛏',
          kind: 'placeholder',
          placeholderMessage: 'Picar piedra · Próximamente podrás obtener piedra para construcciones.',
        },
      ],
    };
  }

  if (asset.id === 'res-log-mossy' || asset.id === 'res-stump') {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🪵',
      actions: [
        walkAction,
        {
          id: 'chop-wood',
          label: 'Cortar leña',
          icon: '🪓',
          kind: 'placeholder',
          placeholderMessage: `Cortar «${asset.name}» · Próximamente te dará madera extra.`,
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

  if (asset.id.startsWith('plant-bush')) {
    return {
      object,
      asset,
      title: asset.name,
      icon: '🌿',
      actions: [
        walkAction,
        {
          id: 'forage-bush',
          label: asset.id === 'plant-bush-berries' ? 'Recolectar bayas' : 'Podar arbusto',
          icon: asset.id === 'plant-bush-berries' ? '🫐' : '✂',
          kind: 'placeholder',
          placeholderMessage: `Interacción con «${asset.name}» · Próximamente disponible.`,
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
        kind: 'placeholder',
        placeholderMessage: `Observas «${asset.name}».`,
      },
    ],
  };
}
