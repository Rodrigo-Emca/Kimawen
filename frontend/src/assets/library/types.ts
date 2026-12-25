export type AssetCategoryId =
  | 'terrenos'
  | 'arboles'
  | 'plantas'
  | 'piedras-madera'
  | 'agua-muelles'
  | 'estructuras';

export type AssetKind = 'terrain' | 'prop';

/**
 * Estrategia de renderizado HD-2D en Three.js (cámara isométrica diagonal fija 45°):
 * - tile: celda plana en la grilla del terreno o parcela de cultivo
 * - billboard: sprite 2D Soft Pixel Art en vista isométrica diagonal fija (árboles, plantas, rocas, cabañas, cofres, cercas)
 * - structure: estructura multicapa transitable sobre agua (muelles y puentes) con plataforma + barandas en profundidad real
 */
export type RenderStyle3D = 'tile' | 'billboard' | 'structure';

export interface TileFootprint {
  width: number;
  height: number;
}

export interface AssetCategory {
  id: AssetCategoryId;
  label: string;
  kind: AssetKind;
  description: string;
}

export interface AssetDefinition {
  id: string;
  name: string;
  category: AssetCategoryId;
  kind: AssetKind;
  renderStyle: RenderStyle3D;
  footprint: TileFootprint;
  walkable: boolean;
  /** Altura visual aproximada en unidades de tile (solo para props/estructuras). */
  heightTiles?: number;
  /** Color base cálido para previsualización/fallback antes o durante la carga de sprite. */
  colorHint: string;
  accentHint?: string;
  spriteUrl?: string;
  /** Ruta opcional a un modelo 3D externo (.glb/.gltf, ej. Blockbench) para futuras estructuras. */
  modelUrl?: string;
  /** Permite alojar cultivos/semillas encima de este objeto (ej. Tierra Arada). */
  canHostCrops?: boolean;
  /** Puede plantarse/colocarse encima de un objeto con `canHostCrops` (ej. Brotes de Cultivo). */
  isCrop?: boolean;
  tags: string[];
}
