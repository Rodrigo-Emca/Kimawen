import type { AuthState } from '../services/auth-service';
import type { SaveEnvelope } from './types';

export type ConnectionOrbTone = 'online' | 'offline' | 'guest';
export type RuntimePlatformKind = 'pc' | 'web';

/** Intervalo del ping liviano a `/api/health` (sin consultar BBDD) para detectar cortes reales de WiFi. */
export const CONNECTION_HEALTH_PING_INTERVAL_MS = 20_000;
export const CONNECTION_HEALTH_PING_TIMEOUT_MS = 4_000;

export interface ConnectionHealthSnapshot {
  readonly tone: ConnectionOrbTone;
  readonly platform: RuntimePlatformKind;
  readonly statusTitle: string;
  readonly hoverTooltip: string;
  readonly autosaveLabel: string;
  readonly guidance: string;
  readonly saveVersion: number | null;
  readonly lastSavedAt: string | null;
  readonly hasPendingLocalChanges: boolean;
  readonly canSyncCloud: boolean;
  /** True en navegador/móvil sin cuenta: el guardado está bloqueado hasta iniciar sesión o registrarse. */
  readonly isSaveLockedGuest: boolean;
}

export function detectRuntimePlatform(): RuntimePlatformKind {
  try {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const proto = typeof window !== 'undefined' ? window.location.protocol : '';
    if (/electron/i.test(ua) || proto === 'file:') {
      return 'pc';
    }
  } catch {
    // Fallback web
  }
  return 'web';
}

export async function probeBackendHealth(params: {
  readonly apiBaseUrl: string;
  readonly fetchImpl?: typeof fetch | null;
  readonly timeoutMs?: number;
}): Promise<boolean> {
  const baseUrl = params.apiBaseUrl.replace(/\/+$/, '');
  const fetcher =
    params.fetchImpl ??
    (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

  if (!baseUrl || !fetcher) {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
  }

  const timeoutMs = params.timeoutMs ?? CONNECTION_HEALTH_PING_TIMEOUT_MS;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller !== null
      ? globalThis.setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const response = await fetcher(`${baseUrl}/api/health`, {
      method: 'GET',
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {}),
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    if (timer !== null) {
      globalThis.clearTimeout(timer);
    }
  }
}

export function computeConnectionHealthSnapshot(params: {
  readonly authState: AuthState;
  readonly isBrowserOnline: boolean;
  readonly isServerReachable?: boolean;
  readonly lastCloudSyncFailed?: boolean;
  readonly envelope: SaveEnvelope | null;
  readonly platform?: RuntimePlatformKind;
}): ConnectionHealthSnapshot {
  const platform = params.platform ?? detectRuntimePlatform();
  const isAuthenticated =
    params.authState.status === 'authenticated' && Boolean(params.authState.user);
  const saveVersion =
    params.envelope && params.envelope.saveVersion > 0 ? params.envelope.saveVersion : null;
  const lastSavedAt = params.envelope?.updatedAt ?? null;
  const hasPendingLocalChanges =
    params.envelope?.syncStatus === 'dirty' || params.envelope?.syncStatus === 'conflict';

  // ⚪ Orbe gris: usuario sin cuenta (invitado) -> autoguardado desactivado
  if (!isAuthenticated) {
    if (platform === 'pc') {
      return {
        tone: 'guest',
        platform,
        statusTitle: 'Modo invitado en PC (sin cuenta)',
        hoverTooltip:
          'Sin cuenta vinculada · Autoguardado online desactivado (guardado local en PC; te recomendamos iniciar sesión)',
        autosaveLabel: 'Autoguardado online desactivado · Guardado local disponible en PC',
        guidance:
          'Podés jugar offline sin problemas: tus datos de partida se guardan en tu PC. Igualmente te recomendamos registrarte o iniciar sesión para respaldar tu progreso en la nube y jugar en otros dispositivos.',
        saveVersion: null,
        lastSavedAt,
        hasPendingLocalChanges: false,
        canSyncCloud: false,
        isSaveLockedGuest: false,
      };
    }

    return {
      tone: 'guest',
      platform,
      statusTitle: 'Modo invitado (sin cuenta)',
      hoverTooltip:
        'Sin cuenta vinculada · Guardado desactivado en navegador/móvil (iniciá sesión o registrate para guardar)',
      autosaveLabel: 'Desactivado · Requiere cuenta para guardar tu progreso',
      guidance:
        'Estás jugando sin cuenta desde el navegador. No guardamos el progreso en modo invitado: registrate o iniciá sesión con tu cuenta para guardar tu viaje en la nube.',
      saveVersion: null,
      lastSavedAt: null,
      hasPendingLocalChanges: false,
      canSyncCloud: false,
      isSaveLockedGuest: true,
    };
  }

  const isOffline =
    !params.isBrowserOnline ||
    params.isServerReachable === false ||
    Boolean(params.lastCloudSyncFailed);

  // 🔴 Orbe rojo: autenticado pero sin conexión a internet / nube no alcanzable
  if (isOffline) {
    if (platform === 'pc') {
      return {
        tone: 'offline',
        platform,
        statusTitle: 'Sin conexión · Respaldo local en PC',
        hoverTooltip:
          'Sin conexión · Autoguardado online pausado (autoguardado local activo en tu PC)',
        autosaveLabel: 'Online pausado · Autoguardado local activo en archivo del sistema',
        guidance:
          'No detectamos conexión a internet. Tu partida sigue guardándose periódicamente de forma local en tu PC y se sincronizará automáticamente con la nube cuando recuperes la conexión.',
        saveVersion,
        lastSavedAt,
        hasPendingLocalChanges: true,
        canSyncCloud: true,
        isSaveLockedGuest: false,
      };
    }

    return {
      tone: 'offline',
      platform,
      statusTitle: 'Sin conexión · Respaldo en navegador',
      hoverTooltip:
        'Sin conexión · Autoguardado online desactivado (respaldo periódico en el navegador). Guardá manualmente y reconectate.',
      autosaveLabel: 'Online desactivado · Respaldo periódico en el navegador',
      guidance:
        'Revisá tu conexión a internet. No te preocupes, guardamos tu partida en local en el navegador; presioná «💾 Guardar» para asegurar tus avances, no cierres el navegador e intentá reconectarte.',
      saveVersion,
      lastSavedAt,
      hasPendingLocalChanges: true,
      canSyncCloud: true,
      isSaveLockedGuest: false,
    };
  }

  // 🟢 Orbe verde: autenticado y en línea -> autoguardado híbrido inteligente activo
  return {
    tone: 'online',
    platform,
    statusTitle: 'En línea · Autoguardado activo',
    hoverTooltip: 'En línea · Autoguardado inteligente en la nube activo',
    autosaveLabel: 'Activo (eventos clave, cada 3 min con cambios y al salir)',
    guidance:
      'Tu partida está conectada a la nube de Kimawen. Guardamos automáticamente tus cambios clave, cada 3 minutos si avanzaste y al cerrar o salir al menú.',
    saveVersion,
    lastSavedAt,
    hasPendingLocalChanges,
    canSyncCloud: true,
    isSaveLockedGuest: false,
  };
}
