import {
  getAssetById,
  getTerrainAssets,
  type AssetDefinition,
} from '../../assets/library';
import {
  adjustElevationBrush,
  canPlaceObject,
  clearDiagonalTileAt,
  clearRampTile,
  cloneMapDocument,
  findConnectedObjectsOfSameType,
  findObjectAt,
  findObjectsAt,
  floodFillTerrain,
  getDiagonalTileAt,
  getRotatedFootprint,
  getTerrainAt,
  HistoryStack,
  paintTerrainBrush,
  paintTerrainRect,
  paintTerrainTile,
  paintTerrainTriangle,
  placeObject,
  removeObjectByUid,
  setRampTile,
  type BrushSize,
  type MapDocument,
  type ObjectRotation,
  type PlacedObject,
  type RampDirection,
  type TileCoord,
} from '../../core/map-editor';
import type { TileCornerHit } from '../../scenes/editor/camera-math';

export type EditorTool = 'move' | 'paint' | 'elevate' | 'place' | 'erase' | 'eyedropper';
export type PaintMode = 'brush' | 'rect' | 'fill';
export type ElevationToolMode = 'raise' | 'lower' | 'ramp' | 'clear-ramp';

export const ROTATION_STEPS: readonly ObjectRotation[] = [0, 45, 90, 135, 180, 225, 270, 315];

export interface CarriedGroupItem {
  original: PlacedObject;
  relX: number;
  relY: number;
  rotation: ObjectRotation;
}

export interface CarriedGroupState {
  items: CarriedGroupItem[];
  groupRotation: ObjectRotation;
}

export interface RectSelectionBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EditorStrokeOutcome {
  terrainChanged: boolean;
  objectsChanged: boolean;
  pickedAssetId?: string;
  pickedUpObject?: boolean;
  droppedObject?: boolean;
  selectionChanged?: boolean;
  rectPreviewChanged?: boolean;
  pendingEraseObject?: PlacedObject;
}

/**
 * Estado puro e independiente del DOM para la sesión activa del Editor de Mapas.
 * Coordina herramientas, selección de recursos, brocha, rotación a 45° e historial Undo/Redo.
 */
export class MapEditorState {
  private history: HistoryStack<MapDocument>;
  private workingMap: MapDocument;
  private strokeDirty = false;
  private carriedGroup: CarriedGroupState | null = null;
  private selectedUids = new Set<string>();
  private lastSelectedAnchor: TileCoord | null = null;
  private rectStart: TileCoord | null = null;
  private rectEnd: TileCoord | null = null;

  public activeTool: EditorTool = 'move';
  public paintMode: PaintMode = 'brush';
  public elevationMode: ElevationToolMode = 'raise';
  public rampDirection: RampDirection = 'n';
  public selectedTerrainId: string;
  public selectedPropId: string | null = null;
  public brushSize: BrushSize = 1;
  public placementRotation: ObjectRotation = 0;

  constructor(initialMap: MapDocument, maxHistory = 60) {
    this.history = new HistoryStack(initialMap, cloneMapDocument, maxHistory);
    this.workingMap = this.history.current();

    const defaultTerrain = getTerrainAssets()[0]?.id ?? 'terrain-grass-warm';
    this.selectedTerrainId = defaultTerrain;
    this.selectedPropId = null;
  }

  public getMap(): MapDocument {
    return this.workingMap;
  }

  public getSelectedAsset(): AssetDefinition | undefined {
    if (this.activeTool === 'place') {
      return this.selectedPropId ? getAssetById(this.selectedPropId) : undefined;
    }
    return getAssetById(this.selectedTerrainId);
  }

  public getActiveAssetId(): string | null {
    if (this.activeTool === 'paint') {
      return this.selectedTerrainId;
    }
    if (this.activeTool === 'place') {
      return this.selectedPropId;
    }
    return null;
  }

  public selectAsset(assetId: string): boolean {
    const asset = getAssetById(assetId);
    if (!asset) return false;

    if (this.carriedGroup) {
      this.cancelCarry();
    }
    this.clearStagedSelection();
    this.clearRectSelection();

    if (asset.kind === 'terrain') {
      this.selectedTerrainId = asset.id;
      this.activeTool = 'paint';
      return true;
    }

    this.selectedPropId = asset.id;
    this.activeTool = 'place';
    return true;
  }

  public setTool(tool: EditorTool): boolean {
    let restoredCarried = false;
    if (tool !== 'move' && this.carriedGroup) {
      restoredCarried = this.cancelCarry();
    }
    if (tool !== 'move') {
      this.clearStagedSelection();
    }
    this.clearRectSelection();
    if (tool === 'place') {
      this.selectedPropId = null;
    }
    this.activeTool = tool;
    return restoredCarried;
  }

  public setPaintMode(mode: PaintMode): void {
    this.clearRectSelection();
    this.paintMode = mode;
  }

  public getActiveRectSelection(): RectSelectionBounds | null {
    if (!this.rectStart || !this.rectEnd) return null;
    const minX = Math.min(this.rectStart.x, this.rectEnd.x);
    const maxX = Math.max(this.rectStart.x, this.rectEnd.x);
    const minY = Math.min(this.rectStart.y, this.rectEnd.y);
    const maxY = Math.max(this.rectStart.y, this.rectEnd.y);
    return {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    };
  }

  public isDraggingRect(): boolean {
    return this.rectStart !== null && this.rectEnd !== null;
  }

  public clearRectSelection(): boolean {
    if (!this.rectStart && !this.rectEnd) return false;
    this.rectStart = null;
    this.rectEnd = null;
    return true;
  }

  public clearStagedSelection(): boolean {
    if (this.selectedUids.size === 0) return false;
    this.selectedUids.clear();
    this.lastSelectedAnchor = null;
    return true;
  }

  public hasStagedSelection(): boolean {
    return this.selectedUids.size > 0;
  }

  public getSelectedObjects(): PlacedObject[] {
    if (this.selectedUids.size === 0) return [];
    return this.workingMap.objects.filter((obj) => this.selectedUids.has(obj.uid));
  }

  /**
   * Cancela la acción activa (pensado para la tecla ESC):
   * - Si hay uno o varios objetos suspendidos, los devuelve a sus posiciones originales.
   * - Si hay objetos preseleccionados con Shift, limpia la selección.
   * - Si hay un arrastre de rectángulo en curso, lo cancela sin pintar.
   * - Si hay otra herramienta/colocación/copia activa, limpia la selección y vuelve a Seleccionar.
   */
  public cancelActiveAction(): { restoredCarried: boolean; changed: boolean } {
    if (this.carriedGroup) {
      return { restoredCarried: this.cancelCarry(), changed: true };
    }
    if (this.clearStagedSelection()) {
      return { restoredCarried: false, changed: true };
    }
    if (this.clearRectSelection()) {
      return { restoredCarried: false, changed: true };
    }
    if (this.activeTool !== 'move' || this.selectedPropId !== null) {
      this.selectedPropId = null;
      this.activeTool = 'move';
      return { restoredCarried: false, changed: true };
    }
    return { restoredCarried: false, changed: false };
  }

  public setBrushSize(size: BrushSize): void {
    this.brushSize = size;
  }

  public getCarriedGroup(): CarriedGroupState | null {
    return this.carriedGroup;
  }

  public getCarriedItems(): readonly CarriedGroupItem[] {
    return this.carriedGroup?.items ?? [];
  }

  public isCarryingObject(): boolean {
    return this.carriedGroup !== null && this.carriedGroup.items.length > 0;
  }

  public getActiveRotation(): ObjectRotation {
    if (this.carriedGroup) {
      return this.carriedGroup.items.length === 1
        ? this.carriedGroup.items[0].rotation
        : this.carriedGroup.groupRotation;
    }
    return this.placementRotation;
  }

  public rotatePlacement(stepDelta = 1): ObjectRotation {
    if (this.carriedGroup) {
      if (this.carriedGroup.items.length === 1) {
        const item = this.carriedGroup.items[0];
        const currentIndex = ROTATION_STEPS.indexOf(item.rotation);
        const baseIndex = currentIndex === -1 ? 0 : currentIndex;
        const nextIndex = (baseIndex + stepDelta + ROTATION_STEPS.length) % ROTATION_STEPS.length;
        item.rotation = ROTATION_STEPS[nextIndex];
        // Mantenemos el offset de agarre dentro del nuevo footprint rotado
        const span = getRotatedFootprint(item.original.footprint, item.rotation);
        const grabX = Math.max(0, Math.min(span.width - 1, -item.relX));
        const grabY = Math.max(0, Math.min(span.height - 1, -item.relY));
        item.relX = -grabX;
        item.relY = -grabY;
        this.carriedGroup.groupRotation = item.rotation;
        return item.rotation;
      }

      // Rotación grupal en pasos de 90° respetando grilla y orden relativo
      const quarterSteps = stepDelta >= 0 ? 1 : -1;
      for (const item of this.carriedGroup.items) {
        const span = getRotatedFootprint(item.original.footprint, item.rotation);
        if (quarterSteps > 0) {
          const nextRelX = -(item.relY + span.height - 1);
          const nextRelY = item.relX;
          item.relX = nextRelX;
          item.relY = nextRelY;
          item.rotation = (((item.rotation + 90) % 360) as ObjectRotation);
        } else {
          const nextRelX = item.relY;
          const nextRelY = -(item.relX + span.width - 1);
          item.relX = nextRelX;
          item.relY = nextRelY;
          item.rotation = (((item.rotation + 270) % 360) as ObjectRotation);
        }
      }
      this.carriedGroup.groupRotation = (
        (this.carriedGroup.groupRotation + (quarterSteps > 0 ? 90 : 270)) % 360
      ) as ObjectRotation;
      return this.carriedGroup.groupRotation;
    }

    const currentIndex = ROTATION_STEPS.indexOf(this.placementRotation);
    const baseIndex = currentIndex === -1 ? 0 : currentIndex;
    const nextIndex = (baseIndex + stepDelta + ROTATION_STEPS.length) % ROTATION_STEPS.length;
    this.placementRotation = ROTATION_STEPS[nextIndex];
    return this.placementRotation;
  }

  public getCarriedPlacementsAt(
    hitX: number,
    hitY: number
  ): Array<{ item: CarriedGroupItem; x: number; y: number }> {
    if (!this.carriedGroup) return [];
    return this.carriedGroup.items.map((item) => ({
      item,
      x: hitX + item.relX,
      y: hitY + item.relY,
    }));
  }

  public canDropCarriedAt(hitX: number, hitY: number): boolean {
    if (!this.carriedGroup || this.carriedGroup.items.length === 0) return false;
    const placements = this.getCarriedPlacementsAt(hitX, hitY);
    for (const { item, x, y } of placements) {
      if (
        !canPlaceObject(
          this.workingMap,
          x,
          y,
          item.original.footprint,
          item.rotation,
          item.original.assetId
        )
      ) {
        return false;
      }
    }
    return true;
  }

  public pickupObjectAt(x: number, y: number): boolean {
    if (this.carriedGroup) return false;
    const target = findObjectAt(this.workingMap, x, y);
    if (!target) return false;

    const original: PlacedObject = {
      ...target,
      footprint: { ...target.footprint },
    };

    if (!removeObjectByUid(this.workingMap, target.uid)) {
      return false;
    }

    this.carriedGroup = {
      items: [
        {
          original,
          relX: original.x - x,
          relY: original.y - y,
          rotation: original.rotation,
        },
      ],
      groupRotation: original.rotation,
    };
    return true;
  }

  /**
   * Baja temporalmente los objetos que ya estaban levantados a su posición original
   * y los conserva dentro de `selectedUids` para permitir sumar nuevos objetos con Shift+Clic.
   */
  private demoteCarriedToSelection(): boolean {
    if (!this.carriedGroup) return false;
    const items = this.sortForPlacement(this.carriedGroup.items);
    for (const item of items) {
      placeObject(this.workingMap, {
        uid: item.original.uid,
        assetId: item.original.assetId,
        x: item.original.x,
        y: item.original.y,
        footprint: item.original.footprint,
        rotation: item.original.rotation,
      });
      this.selectedUids.add(item.original.uid);
    }
    this.carriedGroup = null;
    return true;
  }

  /**
   * Al soltar Shift, levanta todos los objetos acumulados en `selectedUids`
   * respetando sus posiciones relativas y orden.
   */
  public liftSelectedGroup(): boolean {
    if (this.carriedGroup || this.selectedUids.size === 0) return false;
    const selected = this.workingMap.objects
      .filter((obj) => this.selectedUids.has(obj.uid))
      .map((obj) => ({ ...obj, footprint: { ...obj.footprint } }));

    if (selected.length === 0) {
      this.selectedUids.clear();
      return false;
    }

    let anchorX: number;
    let anchorY: number;
    if (selected.length === 1 && this.lastSelectedAnchor) {
      anchorX = this.lastSelectedAnchor.x;
      anchorY = this.lastSelectedAnchor.y;
    } else {
      let minX = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      for (const obj of selected) {
        const span = getRotatedFootprint(obj.footprint, obj.rotation);
        minX = Math.min(minX, obj.x);
        maxX = Math.max(maxX, obj.x + span.width - 1);
        minY = Math.min(minY, obj.y);
        maxY = Math.max(maxY, obj.y + span.height - 1);
      }
      anchorX = Math.floor((minX + maxX) / 2);
      anchorY = Math.floor((minY + maxY) / 2);
    }

    for (const obj of selected) {
      removeObjectByUid(this.workingMap, obj.uid);
    }

    this.carriedGroup = {
      items: selected.map((original) => ({
        original,
        relX: original.x - anchorX,
        relY: original.y - anchorY,
        rotation: original.rotation,
      })),
      groupRotation: selected.length === 1 ? selected[0].rotation : 0,
    };
    this.selectedUids.clear();
    this.lastSelectedAnchor = null;
    return true;
  }

  public dropCarriedAt(hitX: number, hitY: number): { dropped: boolean; changed: boolean } {
    if (!this.carriedGroup || this.carriedGroup.items.length === 0) {
      return { dropped: false, changed: false };
    }

    if (!this.canDropCarriedAt(hitX, hitY)) {
      return { dropped: false, changed: false };
    }

    const ordered = this.sortForPlacement(this.carriedGroup.items);
    let anyChanged = false;

    for (const item of ordered) {
      const targetX = hitX + item.relX;
      const targetY = hitY + item.relY;
      placeObject(this.workingMap, {
        uid: item.original.uid,
        assetId: item.original.assetId,
        x: targetX,
        y: targetY,
        footprint: item.original.footprint,
        rotation: item.rotation,
      });
      if (
        targetX !== item.original.x ||
        targetY !== item.original.y ||
        item.rotation !== item.original.rotation
      ) {
        anyChanged = true;
      }
    }

    this.carriedGroup = null;
    if (anyChanged) {
      this.strokeDirty = true;
    }
    return { dropped: true, changed: anyChanged };
  }

  public cancelCarry(): boolean {
    if (!this.carriedGroup) return false;
    const ordered = this.sortForPlacement(this.carriedGroup.items);
    for (const item of ordered) {
      placeObject(this.workingMap, {
        uid: item.original.uid,
        assetId: item.original.assetId,
        x: item.original.x,
        y: item.original.y,
        footprint: item.original.footprint,
        rotation: item.original.rotation,
      });
    }
    this.carriedGroup = null;
    return true;
  }

  private sortForPlacement(items: readonly CarriedGroupItem[]): CarriedGroupItem[] {
    return [...items].sort((a, b) => {
      const hostA = getAssetById(a.original.assetId)?.canHostCrops ? 0 : 1;
      const hostB = getAssetById(b.original.assetId)?.canHostCrops ? 0 : 1;
      return hostA - hostB;
    });
  }

  public canPlaceSelectedAt(x: number, y: number): boolean {
    if (!this.selectedPropId) return false;
    const prop = getAssetById(this.selectedPropId);
    if (!prop || prop.kind !== 'prop') return false;
    return canPlaceObject(
      this.workingMap,
      x,
      y,
      prop.footprint,
      this.placementRotation,
      prop.id
    );
  }

  public canEraseAt(x: number, y: number): boolean {
    if (findObjectAt(this.workingMap, x, y)) return true;
    if (getDiagonalTileAt(this.workingMap, x, y)) return true;
    const baseTerrain = this.workingMap.baseTerrainId || 'terrain-grass-warm';
    const current = getTerrainAt(this.workingMap, x, y);
    return current !== null && current !== baseTerrain;
  }

  public applyAt(
    hit: TileCornerHit,
    triangleMode: boolean,
    isDrag: boolean,
    shiftKey = false,
    ctrlKey = false
  ): EditorStrokeOutcome {
    const outcome: EditorStrokeOutcome = {
      terrainChanged: false,
      objectsChanged: false,
    };

    if (this.activeTool === 'move') {
      if (isDrag) return outcome;

      // Shift + Clic (o Ctrl + Shift + Clic): selección múltiple / suma a los ya levantados
      if (shiftKey) {
        const demoted = this.demoteCarriedToSelection();
        if (demoted) {
          outcome.objectsChanged = true;
        }

        if (ctrlKey) {
          const hitsAtTile = findObjectsAt(this.workingMap, hit.x, hit.y);
          const seed =
            hitsAtTile.find((obj) => getAssetById(obj.assetId)?.canHostCrops) ??
            hitsAtTile[hitsAtTile.length - 1] ??
            null;
          if (seed) {
            const cluster = findConnectedObjectsOfSameType(this.workingMap, seed);
            for (const item of cluster) {
              this.selectedUids.add(item.uid);
            }
            this.lastSelectedAnchor = { x: hit.x, y: hit.y };
            outcome.selectionChanged = true;
          }
          return outcome;
        }

        const target = findObjectAt(this.workingMap, hit.x, hit.y);
        if (target) {
          if (this.selectedUids.has(target.uid)) {
            this.selectedUids.delete(target.uid);
          } else {
            this.selectedUids.add(target.uid);
            this.lastSelectedAnchor = { x: hit.x, y: hit.y };
          }
          outcome.selectionChanged = true;
        }
        return outcome;
      }

      if (this.carriedGroup) {
        const res = this.dropCarriedAt(hit.x, hit.y);
        if (res.dropped) {
          outcome.objectsChanged = true;
          outcome.droppedObject = true;
        }
        return outcome;
      }

      if (this.selectedUids.size > 0) {
        if (this.liftSelectedGroup()) {
          outcome.objectsChanged = true;
          outcome.pickedUpObject = true;
        }
        return outcome;
      }

      if (this.pickupObjectAt(hit.x, hit.y)) {
        outcome.objectsChanged = true;
        outcome.pickedUpObject = true;
      }
      return outcome;
    }

    if (this.activeTool === 'paint') {
      if (this.paintMode === 'fill') {
        if (isDrag) return outcome;
        const changed = floodFillTerrain(this.workingMap, hit.x, hit.y, this.selectedTerrainId);
        outcome.terrainChanged = changed > 0;
        if (outcome.terrainChanged) this.strokeDirty = true;
        return outcome;
      }

      if (this.paintMode === 'rect') {
        if (!isDrag || !this.rectStart) {
          this.rectStart = { x: hit.x, y: hit.y };
          this.rectEnd = { x: hit.x, y: hit.y };
          outcome.rectPreviewChanged = true;
          return outcome;
        }

        let targetX = hit.x;
        let targetY = hit.y;
        if (shiftKey) {
          const dx = hit.x - this.rectStart.x;
          const dy = hit.y - this.rectStart.y;
          const side = Math.max(Math.abs(dx), Math.abs(dy));
          targetX = Math.max(
            0,
            Math.min(this.workingMap.width - 1, this.rectStart.x + Math.sign(dx || 1) * side)
          );
          targetY = Math.max(
            0,
            Math.min(this.workingMap.height - 1, this.rectStart.y + Math.sign(dy || 1) * side)
          );
        }

        this.rectEnd = { x: targetX, y: targetY };
        outcome.rectPreviewChanged = true;
        return outcome;
      }

      if (triangleMode && this.brushSize === 1) {
        outcome.terrainChanged = paintTerrainTriangle(
          this.workingMap,
          hit.x,
          hit.y,
          hit.corner,
          this.selectedTerrainId
        );
      } else {
        const changed = paintTerrainBrush(
          this.workingMap,
          hit.x,
          hit.y,
          this.selectedTerrainId,
          this.brushSize
        );
        outcome.terrainChanged = changed > 0;
      }
      if (outcome.terrainChanged) this.strokeDirty = true;
      return outcome;
    }

    if (this.activeTool === 'elevate') {
      if (this.elevationMode === 'raise' || this.elevationMode === 'lower') {
        const delta = this.elevationMode === 'raise' ? 1 : -1;
        const changed = adjustElevationBrush(
          this.workingMap,
          hit.x,
          hit.y,
          delta,
          this.brushSize
        );
        outcome.terrainChanged = changed > 0;
        outcome.objectsChanged = changed > 0;
        if (changed > 0) this.strokeDirty = true;
        return outcome;
      }
      if (this.elevationMode === 'ramp') {
        const changed = setRampTile(this.workingMap, hit.x, hit.y, this.rampDirection);
        outcome.terrainChanged = changed;
        if (changed) this.strokeDirty = true;
        return outcome;
      }
      const cleared = clearRampTile(this.workingMap, hit.x, hit.y);
      outcome.terrainChanged = cleared;
      if (cleared) this.strokeDirty = true;
      return outcome;
    }

    if (this.activeTool === 'place') {
      if (!this.selectedPropId) return outcome;
      const prop = getAssetById(this.selectedPropId);
      if (!prop || prop.kind !== 'prop') return outcome;

      const placed = placeObject(this.workingMap, {
        assetId: prop.id,
        x: hit.x,
        y: hit.y,
        footprint: prop.footprint,
        rotation: this.placementRotation,
      });
      if (placed) {
        outcome.objectsChanged = true;
        this.strokeDirty = true;
      }
      return outcome;
    }

    if (this.activeTool === 'erase') {
      const existingObj = findObjectAt(this.workingMap, hit.x, hit.y);
      if (existingObj) {
        if (!isDrag) {
          outcome.pendingEraseObject = {
            ...existingObj,
            footprint: { ...existingObj.footprint },
          };
        }
        return outcome;
      }
      if (clearDiagonalTileAt(this.workingMap, hit.x, hit.y)) {
        outcome.terrainChanged = true;
        this.strokeDirty = true;
        return outcome;
      }
      const baseTerrain = this.workingMap.baseTerrainId || 'terrain-grass-warm';
      const currentTerrain = getTerrainAt(this.workingMap, hit.x, hit.y);
      if (currentTerrain && currentTerrain !== baseTerrain) {
        if (paintTerrainTile(this.workingMap, hit.x, hit.y, baseTerrain)) {
          outcome.terrainChanged = true;
          this.strokeDirty = true;
        }
      }
      return outcome;
    }

    if (this.activeTool === 'eyedropper' && !isDrag) {
      const obj = findObjectAt(this.workingMap, hit.x, hit.y);
      if (obj) {
        this.selectedPropId = obj.assetId;
        this.placementRotation = obj.rotation;
        this.activeTool = 'place';
        outcome.pickedAssetId = obj.assetId;
        return outcome;
      }

      const diag = getDiagonalTileAt(this.workingMap, hit.x, hit.y);
      const pickedTerrain =
        triangleMode && diag && diag.corner === hit.corner
          ? diag.terrainId
          : getTerrainAt(this.workingMap, hit.x, hit.y);

      if (pickedTerrain) {
        this.selectedTerrainId = pickedTerrain;
        this.activeTool = 'paint';
        outcome.pickedAssetId = pickedTerrain;
      }
    }

    return outcome;
  }

  public confirmEraseObjectByUid(uid: string): boolean {
    if (!removeObjectByUid(this.workingMap, uid)) return false;
    this.strokeDirty = true;
    return this.commitStroke();
  }

  public finishRectStroke(): boolean {
    if (!this.rectStart || !this.rectEnd) return false;
    const { x: x0, y: y0 } = this.rectStart;
    const { x: x1, y: y1 } = this.rectEnd;
    this.rectStart = null;
    this.rectEnd = null;
    const changed = paintTerrainRect(
      this.workingMap,
      x0,
      y0,
      x1,
      y1,
      this.selectedTerrainId
    );
    if (changed > 0) {
      this.strokeDirty = true;
      return true;
    }
    return false;
  }

  public commitStroke(): boolean {
    if (!this.strokeDirty) return false;
    this.history.push(this.workingMap);
    this.workingMap = this.history.current();
    this.strokeDirty = false;
    return true;
  }

  public canUndo(): boolean {
    return this.history.canUndo();
  }

  public canRedo(): boolean {
    return this.history.canRedo();
  }

  public undo(): MapDocument | null {
    if (this.carriedGroup) {
      this.cancelCarry();
    }
    this.clearStagedSelection();
    const prev = this.history.undo();
    if (!prev) return null;
    this.workingMap = prev;
    this.strokeDirty = false;
    return this.workingMap;
  }

  public redo(): MapDocument | null {
    if (this.carriedGroup) {
      this.cancelCarry();
    }
    this.clearStagedSelection();
    const next = this.history.redo();
    if (!next) return null;
    this.workingMap = next;
    this.strokeDirty = false;
    return this.workingMap;
  }

  public renameActiveMap(nextName: string): void {
    const clean = nextName.trim();
    if (!clean) return;
    this.workingMap.name = clean;
  }

  public replaceMap(nextMap: MapDocument): void {
    this.carriedGroup = null;
    this.clearStagedSelection();
    this.clearRectSelection();
    this.history = new HistoryStack(nextMap, cloneMapDocument, 60);
    this.workingMap = this.history.current();
    this.strokeDirty = false;
  }
}
