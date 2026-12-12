import type { AssetCategory } from './types';

export const ASSET_CATEGORIES: readonly AssetCategory[] = [
  {
    id: 'terrenos',
    label: 'Terrenos',
    kind: 'terrain',
    description: 'Suelos base por tiles: pasto, caminos de tierra, huerta y agua.',
  },
  {
    id: 'arboles',
    label: 'Árboles',
    kind: 'prop',
    description: 'Pinos, robles cálidos y árboles otoñales para bosques y bordes.',
  },
  {
    id: 'plantas',
    label: 'Plantas y Arbustos',
    kind: 'prop',
    description: 'Arbustos, bayas, flores silvestres, juncos y nenúfares.',
  },
  {
    id: 'piedras-madera',
    label: 'Piedras y Madera',
    kind: 'prop',
    description: 'Rocas con musgo, troncos caídos, tocones y cajones de madera.',
  },
  {
    id: 'agua-muelles',
    label: 'Agua y Muelles',
    kind: 'prop',
    description: 'Muelle de pesca, embarcadero de carga comercial y puentes.',
  },
  {
    id: 'estructuras',
    label: 'Estructuras y Granja',
    kind: 'prop',
    description: 'Cabaña inicial, cercas, estacas de expansión y cultivos.',
  },
] as const;
