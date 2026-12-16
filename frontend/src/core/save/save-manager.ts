import { getBackendApiBaseUrl } from '../api-config';
import {
  CharacterProfileStore,
  type PlayerCharacterProfile,
} from '../characters';
import type { AuthState } from '../services/auth-service';
import {
  clearSavedAdventureLocalData,
  PLAYER_WORLD_DISCOVERY_STORAGE_KEY,
} from '../services/title-menu-state';
import type { StorageLike } from '../types';
import type { PlayerWorldDiscoveryState } from '../world-atlas';
import {
  detectRuntimePlatform,
  type RuntimePlatformKind,
} from './connection-health';
import {
  createEmptySavePayload,
  extractCharacterProfileFromSave,
  normalizeSavePayload,
} from './save-serializer';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  DEFAULT_SAVE_MAP_ID,
  type KimawenSavePayloadV1,
  type RemoteSaveRecord,
  type SaveEnvelope,
} from './types';

export const SAVE_ENVELOPE_STORAGE_KEY = 'kimawen_save_envelope_v1';
export const PENDING_POST_AUTH_SAVE_KEY = 'kimawen_pending_post_auth_save_v1';

export type SaveSyncOutcome =
  | { readonly kind: 'guest'; readonly localEnvelope: SaveEnvelope | null }
  | { readonly kind: 'empty' }
  | { readonly kind: 'pulled-cloud'; readonly envelope: SaveEnvelope }
  | { readonly kind: 'uploaded-local'; readonly envelope: SaveEnvelope }
  | {
      readonly kind: 'conflict';
      readonly localEnvelope: SaveEnvelope;
      readonly remoteEnvelope: SaveEnvelope;
    }
  | {
      readonly kind: 'offline';
      readonly localEnvelope: SaveEnvelope | null;
      readonly message: string;
    }
  | {
      readonly kind: 'name-taken';
      readonly localEnvelope: SaveEnvelope;
      readonly message: string;
    };

export type SaveProgressResult =
  | {
      readonly ok: true;
      readonly mode: 'cloud' | 'local' | 'local-fallback';
      readonly envelope: SaveEnvelope;
      readonly warning?: string;
    }
  | {
      readonly ok: false;
      readonly code: 'SAVE_CONFLICT';
      readonly message: string;
      readonly localEnvelope: SaveEnvelope;
      readonly remoteEnvelope: SaveEnvelope | null;
    }
  | {
      readonly ok: false;
      readonly code: 'NAME_TAKEN';
      readonly message: string;
      readonly localEnvelope: SaveEnvelope;
    }
  | {
      readonly ok: false;
      readonly code: 'AUTH_REQUIRED';
      readonly message: string;
    };

export interface RemoteNameCheckResponse {
  readonly valid: boolean;
  readonly available: boolean;
  readonly code: string;
  readonly message: string;
}

export interface SaveManagerOptions {
  readonly storage?: StorageLike | null;
  readonly sessionStorage?: StorageLike | null;
  readonly platform?: RuntimePlatformKind;
  readonly apiBaseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function getBrowserSessionStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function readStoredDiscovery(storage: StorageLike | null): PlayerWorldDiscoveryState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerWorldDiscoveryState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      currentSettlementId:
        typeof parsed.currentSettlementId === 'string' ? parsed.currentSettlementId : null,
      unlockedRegionIds: Array.isArray(parsed.unlockedRegionIds) ? parsed.unlockedRegionIds : [],
      discoveredSettlementIds: Array.isArray(parsed.discoveredSettlementIds)
        ? parsed.discoveredSettlementIds
        : [],
      mentionedSettlementIds: Array.isArray(parsed.mentionedSettlementIds)
        ? parsed.mentionedSettlementIds
        : [],
      customMarkers: Array.isArray(parsed.customMarkers) ? parsed.customMarkers : [],
    };
  } catch {
    return null;
  }
}

function writeStoredDiscovery(
  storage: StorageLike | null,
  world: KimawenSavePayloadV1['world']
): void {
  if (!storage) return;
  const hasMeaningfulWorld =
    world.unlockedRegionIds.length > 0 ||
    world.discoveredSettlementIds.length > 0 ||
    world.customMarkers.length > 0 ||
    world.currentSettlementId !== null;
  if (!hasMeaningfulWorld) return;
  try {
    storage.setItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY, JSON.stringify(world));
  } catch {
    // Ignorar errores de almacenamiento restringido
  }
}

function remoteRecordToEnvelope(record: RemoteSaveRecord | null | undefined): SaveEnvelope | null {
  if (!record || typeof record !== 'object') return null;
  const normalized = normalizeSavePayload(record.payload);
  if (!normalized) return null;
  return {
    playerId: record.playerId,
    characterName: record.characterName || normalized.character.name,
    saveVersion: Number(record.saveVersion) || 1,
    schemaVersion: Number(record.schemaVersion) || normalized.schemaVersion,
    mapId: record.mapId || normalized.location.mapId || DEFAULT_SAVE_MAP_ID,
    payload: normalized,
    createdAt: record.createdAt || normalized.character.createdAt,
    updatedAt: record.updatedAt || new Date().toISOString(),
    syncStatus: 'synced',
  };
}

function buildAuthHeaders(authState?: AuthState): Record<string, string> {
  const headers: Record<string, string> = {};
  if (authState?.accessToken) {
    headers.Authorization = `Bearer ${authState.accessToken}`;
  }
  return headers;
}

/**
 * Gestor unificado de partidas de Kimawen (sin DOM):
 * - Guarda siempre en local (`localStorage` / Electron).
 * - Cuando el jugador está autenticado, sincroniza contra `/api/saves` con `saveVersion`
 *   y detección de conflictos (`409 SAVE_CONFLICT`) + unicidad global de nombre (`409 NAME_TAKEN`).
 */
export class SaveManager {
  private readonly storage: StorageLike | null;
  private readonly sessionStorage: StorageLike | null;
  private readonly platform: RuntimePlatformKind;
  private readonly profileStore: CharacterProfileStore;
  private readonly apiBaseUrl: string;
  private readonly fetchImpl: typeof fetch | null;

  constructor(options: SaveManagerOptions = {}) {
    this.storage = options.storage !== undefined ? options.storage : getBrowserStorage();
    this.sessionStorage =
      options.sessionStorage !== undefined ? options.sessionStorage : getBrowserSessionStorage();
    this.platform = options.platform ?? detectRuntimePlatform();
    this.profileStore = new CharacterProfileStore(this.storage);
    this.apiBaseUrl = (options.apiBaseUrl ?? getBackendApiBaseUrl()).replace(/\/+$/, '');
    this.fetchImpl =
      options.fetchImpl ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  }

  public getPlatform(): RuntimePlatformKind {
    return this.platform;
  }

  /**
   * En navegador/móvil sin cuenta no se persiste ni en BBDD ni en localStorage.
   * En la app instalada de PC (`platform === 'pc'`) sí se permite guardar localmente sin cuenta.
   */
  public canPersistLocally(authState: AuthState): boolean {
    if (authState.status === 'authenticated' && Boolean(authState.user)) {
      return true;
    }
    return this.platform === 'pc';
  }

  public stashPendingPostAuthSave(payload: KimawenSavePayloadV1): void {
    if (!this.sessionStorage) return;
    try {
      this.sessionStorage.setItem(PENDING_POST_AUTH_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }

  public consumePendingPostAuthSave(): KimawenSavePayloadV1 | null {
    if (!this.sessionStorage) return null;
    try {
      const raw = this.sessionStorage.getItem(PENDING_POST_AUTH_SAVE_KEY);
      if (!raw) return null;
      this.clearPendingPostAuthSave();
      return normalizeSavePayload(JSON.parse(raw));
    } catch {
      this.clearPendingPostAuthSave();
      return null;
    }
  }

  public clearPendingPostAuthSave(): void {
    if (!this.sessionStorage) return;
    try {
      if (this.sessionStorage.removeItem) {
        this.sessionStorage.removeItem(PENDING_POST_AUTH_SAVE_KEY);
      } else {
        this.sessionStorage.setItem(PENDING_POST_AUTH_SAVE_KEY, '');
      }
    } catch {
      // Ignorar errores de almacenamiento restringido
    }
  }

  public loadLocalEnvelope(): SaveEnvelope | null {
    if (this.storage) {
      try {
        const raw = this.storage.getItem(SAVE_ENVELOPE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<SaveEnvelope>;
          const normalized = normalizeSavePayload(parsed?.payload);
          if (normalized) {
            return {
              playerId: typeof parsed.playerId === 'string' ? parsed.playerId : null,
              characterName:
                typeof parsed.characterName === 'string' && parsed.characterName.trim()
                  ? parsed.characterName.trim()
                  : normalized.character.name,
              saveVersion:
                typeof parsed.saveVersion === 'number' && parsed.saveVersion >= 0
                  ? Math.floor(parsed.saveVersion)
                  : 0,
              schemaVersion: normalized.schemaVersion,
              mapId:
                typeof parsed.mapId === 'string' && parsed.mapId.trim()
                  ? parsed.mapId.trim()
                  : normalized.location.mapId,
              payload: normalized,
              createdAt:
                typeof parsed.createdAt === 'string' && parsed.createdAt
                  ? parsed.createdAt
                  : normalized.character.createdAt,
              updatedAt:
                typeof parsed.updatedAt === 'string' && parsed.updatedAt
                  ? parsed.updatedAt
                  : new Date().toISOString(),
              syncStatus:
                parsed.syncStatus === 'synced' ||
                parsed.syncStatus === 'dirty' ||
                parsed.syncStatus === 'conflict' ||
                parsed.syncStatus === 'local-only'
                  ? parsed.syncStatus
                  : 'local-only',
            };
          }
        }
      } catch {
        // Fallback a perfil legado
      }
    }

    // Compatibilidad con partidas previas guardadas solo en CharacterProfileStore
    const legacyProfile = this.profileStore.loadActiveProfile();
    if (!legacyProfile) return null;

    const discovery = readStoredDiscovery(this.storage);
    const payload = createEmptySavePayload(legacyProfile, { discovery });
    const now = new Date().toISOString();
    return {
      playerId: null,
      characterName: legacyProfile.name,
      saveVersion: 0,
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      mapId: payload.location.mapId,
      payload,
      createdAt: legacyProfile.createdAt,
      updatedAt: now,
      syncStatus: 'local-only',
    };
  }

  public saveLocalEnvelope(envelope: SaveEnvelope): void {
    if (this.storage) {
      try {
        this.storage.setItem(SAVE_ENVELOPE_STORAGE_KEY, JSON.stringify(envelope));
      } catch {
        // Ignorar errores de cuota/almacenamiento restringido
      }
    }

    const profile = extractCharacterProfileFromSave(envelope.payload);
    if (profile) {
      this.profileStore.saveActiveProfile(profile);
    }
    writeStoredDiscovery(this.storage, envelope.payload.world);
  }

  public clearLocalData(previousProfile?: PlayerCharacterProfile | null): void {
    const profileToRelease = previousProfile ?? this.profileStore.loadActiveProfile();
    clearSavedAdventureLocalData(this.storage, profileToRelease);
    if (!this.storage) return;
    try {
      if (this.storage.removeItem) {
        this.storage.removeItem(SAVE_ENVELOPE_STORAGE_KEY);
      } else {
        this.storage.setItem(SAVE_ENVELOPE_STORAGE_KEY, '');
      }
    } catch {
      // Ignorar errores de almacenamiento restringido
    }
  }

  public async fetchCloudSave(authState: AuthState): Promise<{
    ok: boolean;
    hasSave: boolean;
    envelope: SaveEnvelope | null;
    status?: number;
  }> {
    if (
      authState.status !== 'authenticated' ||
      !authState.user ||
      !this.apiBaseUrl ||
      !this.fetchImpl
    ) {
      return { ok: false, hasSave: false, envelope: null };
    }

    try {
      const response = await this.fetchImpl(`${this.apiBaseUrl}/api/saves`, {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(authState),
      });
      if (!response.ok) {
        return { ok: false, hasSave: false, envelope: null, status: response.status };
      }
      const data = (await response.json()) as {
        hasSave?: boolean;
        save?: RemoteSaveRecord | null;
      };
      const envelope = remoteRecordToEnvelope(data.save);
      return {
        ok: true,
        hasSave: Boolean(data.hasSave && envelope),
        envelope,
        status: 200,
      };
    } catch {
      return { ok: false, hasSave: false, envelope: null };
    }
  }

  public async syncOnAuthChange(authState: AuthState): Promise<SaveSyncOutcome> {
    const localEnvelope = this.loadLocalEnvelope();
    if (authState.status !== 'authenticated' || !authState.user) {
      return { kind: 'guest', localEnvelope };
    }

    if (!this.apiBaseUrl || !this.fetchImpl) {
      return {
        kind: 'offline',
        localEnvelope,
        message: 'Sin conexión con el servidor de partidas; jugando con datos locales.',
      };
    }

    const remoteRes = await this.fetchCloudSave(authState);
    if (!remoteRes.ok) {
      return {
        kind: 'offline',
        localEnvelope,
        message: 'No pudimos consultar la nube en este momento; continuás con tu respaldo local.',
      };
    }

    const remoteEnvelope = remoteRes.envelope;

    // Caso 1: Ni nube ni local tienen partida
    if (!remoteEnvelope && !localEnvelope) {
      return { kind: 'empty' };
    }

    // Caso 2: Hay partida en nube y NO hay local -> descargarla
    if (remoteEnvelope && !localEnvelope) {
      this.saveLocalEnvelope(remoteEnvelope);
      return { kind: 'pulled-cloud', envelope: remoteEnvelope };
    }

    // Caso 3: NO hay partida en nube pero SÍ hay partida local (invitado -> cuenta nueva) -> subirla
    if (!remoteEnvelope && localEnvelope) {
      // Si el local pertenecía a OTRO jugador distinto, limpiamos para no mezclar cuentas
      if (localEnvelope.playerId && localEnvelope.playerId !== authState.user.id) {
        this.clearLocalData();
        return { kind: 'empty' };
      }

      const upload = await this.saveProgress(localEnvelope.payload, authState, {
        forceOverwrite: false,
      });
      if (upload.ok && upload.mode === 'cloud') {
        return { kind: 'uploaded-local', envelope: upload.envelope };
      }
      if (!upload.ok && upload.code === 'NAME_TAKEN') {
        return {
          kind: 'name-taken',
          localEnvelope: upload.localEnvelope,
          message: upload.message,
        };
      }
      return {
        kind: 'offline',
        localEnvelope,
        message: 'Tu partida local quedó guardada en este dispositivo (pendiente de subir).',
      };
    }

    // Caso 4: Existen AMBAS (remoteEnvelope y localEnvelope)
    if (remoteEnvelope && localEnvelope) {
      // Si el local pertenecía a otra cuenta distinta, reemplaza directo por la nube del usuario actual
      if (localEnvelope.playerId && localEnvelope.playerId !== authState.user.id) {
        this.saveLocalEnvelope(remoteEnvelope);
        return { kind: 'pulled-cloud', envelope: remoteEnvelope };
      }

      const samePlayer = localEnvelope.playerId === authState.user.id;
      const isCleanSameVersion =
        samePlayer &&
        localEnvelope.syncStatus === 'synced' &&
        localEnvelope.saveVersion === remoteEnvelope.saveVersion;
      if (isCleanSameVersion) {
        this.saveLocalEnvelope(remoteEnvelope);
        return { kind: 'pulled-cloud', envelope: remoteEnvelope };
      }

      // Si local no tiene cambios sucios y la nube es más nueva -> actualizar en silencio
      if (
        samePlayer &&
        localEnvelope.syncStatus !== 'dirty' &&
        localEnvelope.syncStatus !== 'conflict' &&
        remoteEnvelope.saveVersion >= localEnvelope.saveVersion
      ) {
        this.saveLocalEnvelope(remoteEnvelope);
        return { kind: 'pulled-cloud', envelope: remoteEnvelope };
      }

      // Si local tenía cambios pendientes (`dirty`) sobre la MISMA versión que la nube -> subirlos sin molestar
      if (
        samePlayer &&
        localEnvelope.syncStatus === 'dirty' &&
        localEnvelope.saveVersion === remoteEnvelope.saveVersion
      ) {
        const push = await this.saveProgress(localEnvelope.payload, authState);
        if (push.ok && push.mode === 'cloud') {
          return { kind: 'uploaded-local', envelope: push.envelope };
        }
      }

      // En cualquier otro caso (ej. partida invitado distinta o dos dispositivos divergentes) -> conflicto explícito
      const markedLocal: SaveEnvelope = { ...localEnvelope, syncStatus: 'conflict' };
      this.saveLocalEnvelope(markedLocal);
      return {
        kind: 'conflict',
        localEnvelope: markedLocal,
        remoteEnvelope,
      };
    }

    return { kind: 'empty' };
  }

  public saveLocalBackup(
    rawPayload: KimawenSavePayloadV1,
    authState: AuthState
  ): SaveEnvelope | null {
    if (!this.canPersistLocally(authState)) {
      return null;
    }
    const payload = normalizeSavePayload(rawPayload) ?? rawPayload;
    const current = this.loadLocalEnvelope();
    const now = new Date().toISOString();
    const isAuthenticated = authState.status === 'authenticated' && Boolean(authState.user);
    const samePlayer = Boolean(isAuthenticated && current?.playerId === authState.user?.id);

    const localDraft: SaveEnvelope = {
      playerId: isAuthenticated ? authState.user!.id : null,
      characterName: payload.character.name,
      saveVersion: samePlayer ? current!.saveVersion : 0,
      schemaVersion: payload.schemaVersion,
      mapId: payload.location.mapId || DEFAULT_SAVE_MAP_ID,
      payload,
      createdAt: current?.createdAt ?? payload.character.createdAt ?? now,
      updatedAt: now,
      syncStatus: isAuthenticated ? 'dirty' : 'local-only',
    };

    this.saveLocalEnvelope(localDraft);
    return localDraft;
  }

  public async saveProgress(
    rawPayload: KimawenSavePayloadV1,
    authState: AuthState,
    options: { forceOverwrite?: boolean; keepalive?: boolean } = {}
  ): Promise<SaveProgressResult> {
    if (!this.canPersistLocally(authState)) {
      return {
        ok: false,
        code: 'AUTH_REQUIRED',
        message: 'Para guardar tu progreso, por favor registrate o iniciá sesión con tu cuenta.',
      };
    }

    const payload = normalizeSavePayload(rawPayload) ?? rawPayload;
    const current = this.loadLocalEnvelope();
    const isAuthenticated = authState.status === 'authenticated' && Boolean(authState.user);
    const samePlayer = Boolean(isAuthenticated && current?.playerId === authState.user?.id);

    const localDraft = this.saveLocalBackup(payload, authState)!;

    if (!isAuthenticated) {
      return { ok: true, mode: 'local', envelope: localDraft };
    }

    if (!this.apiBaseUrl || !this.fetchImpl) {
      return {
        ok: true,
        mode: 'local-fallback',
        envelope: localDraft,
        warning:
          'Revisá tu conexión a internet. No te preocupes, guardamos tu partida en local. No cierres el navegador e intentá reconectarte.',
      };
    }

    try {
      const response = await this.fetchImpl(`${this.apiBaseUrl}/api/saves`, {
        method: 'PUT',
        credentials: 'include',
        keepalive: Boolean(options.keepalive),
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(authState),
        },
        body: JSON.stringify({
          expectedVersion: samePlayer ? current!.saveVersion : 0,
          forceOverwrite: Boolean(options.forceOverwrite),
          schemaVersion: payload.schemaVersion,
          mapId: payload.location.mapId,
          characterName: payload.character.name,
          payload,
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        save?: RemoteSaveRecord;
        error?: string;
        code?: string;
        serverSave?: RemoteSaveRecord | null;
      } | null;

      if (response.ok && body?.save) {
        const synced = remoteRecordToEnvelope(body.save);
        if (synced) {
          this.saveLocalEnvelope(synced);
          return { ok: true, mode: 'cloud', envelope: synced };
        }
      }

      if (response.status === 409 && body?.code === 'SAVE_CONFLICT') {
        const conflictLocal: SaveEnvelope = { ...localDraft, syncStatus: 'conflict' };
        this.saveLocalEnvelope(conflictLocal);
        return {
          ok: false,
          code: 'SAVE_CONFLICT',
          message:
            body.error ??
            'Tu partida fue modificada desde otro dispositivo. Elegí qué versión conservar.',
          localEnvelope: conflictLocal,
          remoteEnvelope: remoteRecordToEnvelope(body.serverSave),
        };
      }

      if (response.status === 409 && body?.code === 'NAME_TAKEN') {
        return {
          ok: false,
          code: 'NAME_TAKEN',
          message:
            body.error ??
            'Ese nombre de personaje ya pertenece a otro viajero. Elegí otro nombre.',
          localEnvelope: localDraft,
        };
      }

      return {
        ok: true,
        mode: 'local-fallback',
        envelope: localDraft,
        warning:
          'No se pudo guardar en la nube. Revisá tu conexión a internet: guardamos tu partida en local. No cierres el navegador e intentá reconectarte.',
      };
    } catch {
      return {
        ok: true,
        mode: 'local-fallback',
        envelope: localDraft,
        warning:
          'Revisá tu conexión a internet. No te preocupes, guardamos tu partida en local. No cierres el navegador e intentá reconectarte.',
      };
    }
  }

  public async resolveConflict(
    choice: 'use-cloud' | 'use-local',
    conflict: { localEnvelope: SaveEnvelope; remoteEnvelope: SaveEnvelope | null },
    authState: AuthState
  ): Promise<SaveProgressResult> {
    if (choice === 'use-cloud' && conflict.remoteEnvelope) {
      const synced: SaveEnvelope = {
        ...conflict.remoteEnvelope,
        syncStatus: 'synced',
      };
      this.saveLocalEnvelope(synced);
      return { ok: true, mode: 'cloud', envelope: synced };
    }

    return this.saveProgress(conflict.localEnvelope.payload, authState, {
      forceOverwrite: true,
    });
  }

  public async deleteSave(
    authState: AuthState,
    previousProfile?: PlayerCharacterProfile | null
  ): Promise<{ ok: boolean; cloudDeleted: boolean }> {
    this.clearLocalData(previousProfile);

    if (
      authState.status !== 'authenticated' ||
      !authState.user ||
      !this.apiBaseUrl ||
      !this.fetchImpl
    ) {
      return { ok: true, cloudDeleted: false };
    }

    try {
      const response = await this.fetchImpl(`${this.apiBaseUrl}/api/saves`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(authState),
      });
      if (!response.ok) {
        return { ok: false, cloudDeleted: false };
      }
      const data = (await response.json().catch(() => null)) as { deleted?: boolean } | null;
      return { ok: true, cloudDeleted: Boolean(data?.deleted) };
    } catch {
      return { ok: false, cloudDeleted: false };
    }
  }

  public async checkRemoteCharacterName(
    rawName: string,
    authState?: AuthState
  ): Promise<RemoteNameCheckResponse | null> {
    if (!this.apiBaseUrl || !this.fetchImpl) return null;
    try {
      const url = `${this.apiBaseUrl}/api/characters/check-name?name=${encodeURIComponent(rawName)}`;
      const response = await this.fetchImpl(url, {
        method: 'GET',
        credentials: 'include',
        headers: buildAuthHeaders(authState),
      });
      const data = (await response.json().catch(() => null)) as
        | Partial<RemoteNameCheckResponse>
        | null;
      if (!data || typeof data.available !== 'boolean') {
        return null;
      }
      return {
        valid: Boolean(data.valid),
        available: Boolean(data.available),
        code: typeof data.code === 'string' ? data.code : data.available ? 'valid' : 'taken',
        message: typeof data.message === 'string' ? data.message : '',
      };
    } catch {
      return null;
    }
  }
}

let sharedSaveManager: SaveManager | null = null;

export function getSaveManager(): SaveManager {
  if (!sharedSaveManager) {
    sharedSaveManager = new SaveManager();
  }
  return sharedSaveManager;
}
