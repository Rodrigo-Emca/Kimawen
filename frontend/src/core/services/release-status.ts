import { APP_VERSION } from '../../config/app-version';
import {
  DEFAULT_RELEASE_STATUS_MANIFEST,
  RELEASE_NOTES_CATALOG,
  type ReleaseNoteEntry,
  type ReleaseStatusManifest,
  type ScheduledMaintenanceWindow,
} from '../../config/release-notes';
import type { StorageLike } from '../types';

export const ARGENTINA_TIMEZONE = 'America/Argentina/Buenos_Aires';
export const DEFAULT_MAINTENANCE_BLOCK_MESSAGE = 'Actualización de versión en progreso';
export const LAST_SEEN_VERSION_STORAGE_KEY = 'kimawen_last_seen_version_v1';
const LEGACY_LAST_SEEN_VERSION_STORAGE_KEY = 'kymos_last_seen_version_v1';

export type MaintenancePhase = 'none' | 'upcoming' | 'active' | 'ended';

export interface MaintenanceStatusEvaluation {
  readonly phase: MaintenancePhase;
  readonly blocksPlay: boolean;
  readonly blockMessage: string;
  readonly bannerTitle: string;
  readonly bannerText: string;
  readonly formattedWindowArt: string;
  readonly window: ScheduledMaintenanceWindow | null;
}

/**
 * Formatea una fecha en horario oficial de Argentina (ART / UTC-3): `DD/MM/YYYY HH:MM hs (ART)`.
 */
export function formatArgentinaDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('es-AR', {
    timeZone: ARGENTINA_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '';

  return `${pick('day')}/${pick('month')}/${pick('year')} ${pick('hour')}:${pick('minute')} hs (hora Argentina)`;
}

/**
 * Formatea una franja horaria completa en hora Argentina (si es el mismo día evita repetir la fecha).
 */
export function formatArgentinaWindow(startDate: Date, endDate: Date): string {
  const dateFmt = new Intl.DateTimeFormat('es-AR', {
    timeZone: ARGENTINA_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeFmt = new Intl.DateTimeFormat('es-AR', {
    timeZone: ARGENTINA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const startDay = dateFmt.format(startDate);
  const endDay = dateFmt.format(endDate);
  const startTime = timeFmt.format(startDate);
  const endTime = timeFmt.format(endDate);

  if (startDay === endDay) {
    return `${startDay} de ${startTime} a ${endTime} hs (hora Argentina)`;
  }
  return `${startDay} ${startTime} hs a ${endDay} ${endTime} hs (hora Argentina)`;
}

/**
 * Evalúa si una ventana de actualización programada está próxima, activa o ya finalizada.
 * Cuando `phase === 'active'`, el juego mantiene visible el menú principal pero bloquea
 * «Iniciar aventura» y «Continuar viaje» con el aviso de actualización en progreso.
 */
export function evaluateMaintenanceWindow(
  windowConfig: ScheduledMaintenanceWindow | null | undefined,
  now: Date = new Date()
): MaintenanceStatusEvaluation {
  if (!windowConfig) {
    return {
      phase: 'none',
      blocksPlay: false,
      blockMessage: DEFAULT_MAINTENANCE_BLOCK_MESSAGE,
      bannerTitle: '',
      bannerText: '',
      formattedWindowArt: '',
      window: null,
    };
  }

  const startMs = Date.parse(windowConfig.startsAt);
  const endMs = Date.parse(windowConfig.endsAt);
  const nowMs = now.getTime();

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return {
      phase: 'none',
      blocksPlay: false,
      blockMessage: DEFAULT_MAINTENANCE_BLOCK_MESSAGE,
      bannerTitle: '',
      bannerText: '',
      formattedWindowArt: '',
      window: null,
    };
  }

  const startDate = new Date(startMs);
  const endDate = new Date(endMs);
  const formattedWindowArt = formatArgentinaWindow(startDate, endDate);
  const blockMessage =
    windowConfig.blockMessage?.trim() || DEFAULT_MAINTENANCE_BLOCK_MESSAGE;
  const versionSuffix = windowConfig.targetVersion
    ? ` (v${windowConfig.targetVersion.replace(/^v/i, '')})`
    : '';

  if (nowMs < startMs) {
    return {
      phase: 'upcoming',
      blocksPlay: false,
      blockMessage,
      bannerTitle: `Actualización programada${versionSuffix}`,
      bannerText:
        windowConfig.notice?.trim() ||
        `El ${formattedWindowArt} aplicaremos una actualización. Durante ese horario no se podrá iniciar ni continuar partida.`,
      formattedWindowArt,
      window: windowConfig,
    };
  }

  if (nowMs >= startMs && nowMs < endMs) {
    return {
      phase: 'active',
      blocksPlay: true,
      blockMessage,
      bannerTitle: `${blockMessage}${versionSuffix}`,
      bannerText:
        windowConfig.notice?.trim() ||
        `Estamos desplegando mejoras en Kimawen (${formattedWindowArt}). El acceso a las partidas volverá al finalizar.`,
      formattedWindowArt,
      window: windowConfig,
    };
  }

  return {
    phase: 'ended',
    blocksPlay: false,
    blockMessage,
    bannerTitle: '',
    bannerText: '',
    formattedWindowArt,
    window: windowConfig,
  };
}

/**
 * Obtiene la nota de versión correspondiente a `currentVersion` (o la más reciente del catálogo).
 */
export function getReleaseNoteForVersion(
  notes: readonly ReleaseNoteEntry[] = RELEASE_NOTES_CATALOG,
  currentVersion: string = APP_VERSION
): ReleaseNoteEntry | null {
  const clean = currentVersion.trim().replace(/^v/i, '');
  const exact = notes.find((n) => n.version.trim().replace(/^v/i, '') === clean);
  if (exact) return exact;
  return notes[0] ?? null;
}

/**
 * Valida y combina un JSON remoto opcional (`public/release-status.json`) con el catálogo integrado.
 */
export function mergeReleaseStatusManifest(
  rawOverride: unknown,
  base: ReleaseStatusManifest = DEFAULT_RELEASE_STATUS_MANIFEST
): ReleaseStatusManifest {
  if (!rawOverride || typeof rawOverride !== 'object') {
    return base;
  }

  const rec = rawOverride as Record<string, unknown>;
  let scheduledMaintenance: ScheduledMaintenanceWindow | null = base.scheduledMaintenance;

  if (rec.scheduledMaintenance === null) {
    scheduledMaintenance = null;
  } else if (rec.scheduledMaintenance && typeof rec.scheduledMaintenance === 'object') {
    const m = rec.scheduledMaintenance as Record<string, unknown>;
    if (
      typeof m.id === 'string' &&
      typeof m.startsAt === 'string' &&
      typeof m.endsAt === 'string'
    ) {
      scheduledMaintenance = {
        id: m.id,
        startsAt: m.startsAt,
        endsAt: m.endsAt,
        targetVersion: typeof m.targetVersion === 'string' ? m.targetVersion : undefined,
        notice: typeof m.notice === 'string' ? m.notice : undefined,
        blockMessage: typeof m.blockMessage === 'string' ? m.blockMessage : undefined,
      };
    }
  }

  return {
    currentVersion: base.currentVersion,
    scheduledMaintenance,
    notes: base.notes,
  };
}

/**
 * Carga el estado de actualización desde `./release-status.json` (silencioso si falla u offline).
 */
export async function fetchReleaseStatusManifest(): Promise<ReleaseStatusManifest> {
  try {
    const response = await fetch('./release-status.json', { cache: 'no-store' });
    if (!response.ok) return DEFAULT_RELEASE_STATUS_MANIFEST;
    const data: unknown = await response.json();
    return mergeReleaseStatusManifest(data, DEFAULT_RELEASE_STATUS_MANIFEST);
  } catch {
    return DEFAULT_RELEASE_STATUS_MANIFEST;
  }
}

/**
 * Persiste qué versión ya leyó el jugador para mostrar la notificación de novedades
 * automáticamente solo una vez tras cada subida de versión.
 */
export class ReleaseNotesSeenStore {
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
  }

  public getLastSeenVersion(): string | null {
    if (!this.storage) return null;
    try {
      const value =
        this.storage.getItem(LAST_SEEN_VERSION_STORAGE_KEY) ??
        this.storage.getItem(LEGACY_LAST_SEEN_VERSION_STORAGE_KEY);
      return value && value.trim().length > 0 ? value.trim() : null;
    } catch {
      return null;
    }
  }

  public hasUnreadReleaseNotes(currentVersion: string = APP_VERSION): boolean {
    const cleanCurrent = currentVersion.trim().replace(/^v/i, '');
    const seen = this.getLastSeenVersion()?.replace(/^v/i, '') ?? null;
    return seen !== cleanCurrent;
  }

  public markVersionSeen(currentVersion: string = APP_VERSION): void {
    if (!this.storage) return;
    try {
      const cleanCurrent = currentVersion.trim().replace(/^v/i, '');
      this.storage.setItem(LAST_SEEN_VERSION_STORAGE_KEY, cleanCurrent);
    } catch {
      // Ignora almacenamiento restringido
    }
  }
}

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
