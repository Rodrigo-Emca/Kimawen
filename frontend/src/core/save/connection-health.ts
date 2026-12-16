import type { AuthState } from '../services/auth-service';
import type { SaveEnvelope } from './types';

export type ConnectionOrbTone = 'online' | 'offline' | 'guest';
export type RuntimePlatformKind = 'pc' | 'web';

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

export function computeConnectionHealthSnapshot(params: {
  readonly authState: AuthState;
  readonly isBrowserOnline: boolean;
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

  // ⚪ Orbe gris: usuario sin cuenta (invitado) -> sin autoguardado automático
  if (!isAuthenticated) {
    return {
      tone: 'guest',
      platform,
      statusTitle: 'Modo invitado (sin cuenta)',
      hoverTooltip:
        'Modo invitado · Sin cuenta vinculada (autoguardado desactivado; guardá manualmente)',
      autosaveLabel: 'Desactivado · Guardado manual desde el libro',
      guidance:
        platform === 'pc'
          ? 'Estás jugando sin cuenta vinculada. El autoguardado en la nube está desactivado; usá «💾 Guardar» en el libro para conservar tu avance local en esta PC o iniciá sesión desde el menú principal.'
          : 'Estás jugando sin cuenta vinculada. El autoguardado automático está desactivado; usá «💾 Guardar» en el libro o iniciá sesión con Google/Email desde el menú principal para respaldar tu viaje en la nube.',
      saveVersion: null,
      lastSavedAt,
      hasPendingLocalChanges: false,
      canSyncCloud: false,
    };
  }

  const isOffline = !params.isBrowserOnline || Boolean(params.lastCloudSyncFailed);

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
  };
}
