import { isInBounds, isValidMapDimension } from './map-factory';
import { getRotatedFootprint } from './map-operations';
import {
  LEGACY_MAP_FORMAT_VERSION,
  MAP_FORMAT_VERSION,
  MAX_ELEVATION_LEVEL,
  MIN_ELEVATION_LEVEL,
  type DiagonalTileOverlay,
  type MapDocument,
  type MapShape,
  type ObjectRotation,
  type PlacedObject,
  type RampDirection,
  type RampTile,
  type TileCoord,
  type TileSplitCorner,
} from './types';

export type MapParseResult =
  | { ok: true; map: MapDocument }
  | { ok: false; error: string };

const VALID_ROTATIONS = new Set<ObjectRotation>([0, 45, 90, 135, 180, 225, 270, 315]);
const VALID_CORNERS = new Set<TileSplitCorner>(['nw', 'ne', 'sw', 'se']);
const VALID_RAMP_DIRS = new Set<RampDirection>(['n', 's', 'e', 'w']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePlacedObject(
  raw: unknown,
  width: number,
  height: number,
  index: number
): PlacedObject | string {
  if (!isRecord(raw)) return `El objeto #${index} no es un registro válido.`;

  const { uid, assetId, x, y, rotation, footprint } = raw;
  if (typeof uid !== 'string' || !uid.trim()) return `El objeto #${index} no tiene uid válido.`;
  if (typeof assetId !== 'string' || !assetId.trim()) {
    return `El objeto #${index} no tiene assetId válido.`;
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    return `El objeto #${index} tiene coordenadas inválidas.`;
  }
  if (!VALID_ROTATIONS.has(rotation as ObjectRotation)) {
    return `El objeto #${index} tiene una rotación no permitida.`;
  }
  if (
    !isRecord(footprint) ||
    !Number.isInteger(footprint.width) ||
    !Number.isInteger(footprint.height) ||
    (footprint.width as number) < 1 ||
    (footprint.height as number) < 1
  ) {
    return `El objeto #${index} tiene un footprint inválido.`;
  }

  const validRotation = rotation as ObjectRotation;
  const validFootprint = {
    width: footprint.width as number,
    height: footprint.height as number,
  };
  const span = getRotatedFootprint(validFootprint, validRotation);
  const bounds = { width, height };

  if (
    !isInBounds(bounds, x as number, y as number) ||
    !isInBounds(bounds, (x as number) + span.width - 1, (y as number) + span.height - 1)
  ) {
    return `El objeto #${index} (${assetId}) se sale de los límites del mapa.`;
  }

  return {
    uid,
    assetId,
    x: x as number,
    y: y as number,
    rotation: validRotation,
    footprint: validFootprint,
  };
}

export function serializeMapDocument(map: MapDocument): string {
  return JSON.stringify(map);
}

export function parseMapDocument(rawJson: string): MapParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'El archivo no contiene un JSON válido.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'El contenido raíz del mapa debe ser un objeto JSON.' };
  }

  if (
    parsed.formatVersion !== MAP_FORMAT_VERSION &&
    parsed.formatVersion !== LEGACY_MAP_FORMAT_VERSION
  ) {
    return {
      ok: false,
      error: `Versión de formato no soportada (se esperaba ${MAP_FORMAT_VERSION}).`,
    };
  }

  if (typeof parsed.id !== 'string' || !parsed.id.trim()) {
    return { ok: false, error: 'Falta un identificador válido del mapa.' };
  }

  if (typeof parsed.name !== 'string' || !parsed.name.trim()) {
    return { ok: false, error: 'Falta el nombre del mapa.' };
  }

  if (
    typeof parsed.width !== 'number' ||
    typeof parsed.height !== 'number' ||
    !isValidMapDimension(parsed.width) ||
    !isValidMapDimension(parsed.height)
  ) {
    return { ok: false, error: 'Las dimensiones del mapa son inválidas.' };
  }

  if (typeof parsed.baseTerrainId !== 'string' || !parsed.baseTerrainId.trim()) {
    return { ok: false, error: 'Falta un terreno base válido.' };
  }

  if (
    !Array.isArray(parsed.terrainPalette) ||
    parsed.terrainPalette.length === 0 ||
    !parsed.terrainPalette.every((item) => typeof item === 'string' && item.trim().length > 0)
  ) {
    return { ok: false, error: 'La paleta de terrenos es inválida.' };
  }

  const expectedCells = parsed.width * parsed.height;
  if (!Array.isArray(parsed.terrainCells) || parsed.terrainCells.length !== expectedCells) {
    return {
      ok: false,
      error: `La grilla de terrenos debe tener exactamente ${expectedCells} celdas.`,
    };
  }

  const maxPaletteIndex = parsed.terrainPalette.length - 1;
  for (let i = 0; i < parsed.terrainCells.length; i += 1) {
    const cell = parsed.terrainCells[i];
    if (!Number.isInteger(cell) || cell < 0 || cell > maxPaletteIndex) {
      return { ok: false, error: `La celda #${i} apunta a un terreno inexistente.` };
    }
  }

  if (!Array.isArray(parsed.objects)) {
    return { ok: false, error: 'La lista de objetos del mapa es inválida.' };
  }

  const objects: PlacedObject[] = [];
  for (let i = 0; i < parsed.objects.length; i += 1) {
    const objResult = parsePlacedObject(parsed.objects[i], parsed.width, parsed.height, i);
    if (typeof objResult === 'string') {
      return { ok: false, error: objResult };
    }
    objects.push(objResult);
  }

  const diagonalTiles: DiagonalTileOverlay[] = [];
  if (parsed.diagonalTiles !== undefined) {
    if (!Array.isArray(parsed.diagonalTiles)) {
      return { ok: false, error: 'La lista de divisiones diagonales (diagonalTiles) es inválida.' };
    }
    const bounds = { width: parsed.width, height: parsed.height };
    for (let i = 0; i < parsed.diagonalTiles.length; i += 1) {
      const entry = parsed.diagonalTiles[i];
      if (!isRecord(entry)) {
        return { ok: false, error: `La división diagonal #${i} no es un registro válido.` };
      }
      if (!Number.isInteger(entry.x) || !Number.isInteger(entry.y)) {
        return { ok: false, error: `La división diagonal #${i} tiene coordenadas inválidas.` };
      }
      if (!isInBounds(bounds, entry.x as number, entry.y as number)) {
        return { ok: false, error: `La división diagonal #${i} está fuera del mapa.` };
      }
      if (!VALID_CORNERS.has(entry.corner as TileSplitCorner)) {
        return { ok: false, error: `La división diagonal #${i} tiene una esquina inválida.` };
      }
      if (typeof entry.terrainId !== 'string' || !entry.terrainId.trim()) {
        return { ok: false, error: `La división diagonal #${i} no tiene terrainId válido.` };
      }
      diagonalTiles.push({
        x: entry.x as number,
        y: entry.y as number,
        corner: entry.corner as TileSplitCorner,
        terrainId: entry.terrainId.trim(),
      });
    }
  }

  const shape: MapShape | undefined =
    parsed.shape === 'hex' || parsed.shape === 'rect' ? parsed.shape : undefined;

  let elevationCells: number[] | undefined;
  if (parsed.elevationCells !== undefined) {
    if (!Array.isArray(parsed.elevationCells) || parsed.elevationCells.length !== expectedCells) {
      return {
        ok: false,
        error: `La grilla de elevaciones debe tener exactamente ${expectedCells} celdas.`,
      };
    }
    elevationCells = new Array<number>(expectedCells);
    for (let i = 0; i < expectedCells; i += 1) {
      const val = parsed.elevationCells[i];
      if (!Number.isInteger(val) || val < MIN_ELEVATION_LEVEL || val > MAX_ELEVATION_LEVEL) {
        return {
          ok: false,
          error: `Nivel de elevación inválido en celda #${i}.`,
        };
      }
      elevationCells[i] = val;
    }
  }

  let ramps: RampTile[] | undefined;
  if (parsed.ramps !== undefined) {
    if (!Array.isArray(parsed.ramps)) {
      return { ok: false, error: 'La lista de rampas (ramps) es inválida.' };
    }
    const bounds = { width: parsed.width, height: parsed.height };
    ramps = [];
    for (let i = 0; i < parsed.ramps.length; i += 1) {
      const entry = parsed.ramps[i];
      if (!isRecord(entry) || !Number.isInteger(entry.x) || !Number.isInteger(entry.y)) {
        return { ok: false, error: `La rampa #${i} tiene coordenadas inválidas.` };
      }
      if (!isInBounds(bounds, entry.x as number, entry.y as number)) {
        return { ok: false, error: `La rampa #${i} está fuera del mapa.` };
      }
      if (!VALID_RAMP_DIRS.has(entry.upDir as RampDirection)) {
        return { ok: false, error: `La rampa #${i} tiene dirección inválida.` };
      }
      ramps.push({
        x: entry.x as number,
        y: entry.y as number,
        upDir: entry.upDir as RampDirection,
      });
    }
  }

  let spawnPoint: TileCoord | undefined;
  if (parsed.spawnPoint !== undefined) {
    const bounds = { width: parsed.width, height: parsed.height };
    if (
      isRecord(parsed.spawnPoint) &&
      Number.isInteger(parsed.spawnPoint.x) &&
      Number.isInteger(parsed.spawnPoint.y) &&
      isInBounds(bounds, parsed.spawnPoint.x as number, parsed.spawnPoint.y as number)
    ) {
      spawnPoint = { x: parsed.spawnPoint.x as number, y: parsed.spawnPoint.y as number };
    }
  }

  const createdAt =
    typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString();
  const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : createdAt;

  return {
    ok: true,
    map: {
      formatVersion: MAP_FORMAT_VERSION,
      id: parsed.id,
      name: parsed.name.trim(),
      width: parsed.width,
      height: parsed.height,
      ...(shape ? { shape } : {}),
      baseTerrainId: parsed.baseTerrainId,
      terrainPalette: [...(parsed.terrainPalette as string[])],
      terrainCells: [...(parsed.terrainCells as number[])],
      ...(elevationCells ? { elevationCells } : {}),
      ...(ramps ? { ramps } : {}),
      ...(spawnPoint ? { spawnPoint } : {}),
      diagonalTiles,
      objects,
      createdAt,
      updatedAt,
    },
  };
}
