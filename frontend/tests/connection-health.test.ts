import { describe, expect, it } from 'vitest';
import {
  computeConnectionHealthSnapshot,
  createEmptySavePayload,
  probeBackendHealth,
  type SaveEnvelope,
} from '../src/core/save';
import {
  createPlayerCharacterProfile,
  getDefaultPlayableCharacter,
} from '../src/core/characters';
import type { AuthState } from '../src/core/services/auth-service';

const AUTH_STATE: AuthState = {
  status: 'authenticated',
  user: {
    id: 'usr-1',
    email: 'viajero@kimawen.app',
    name: 'Viajero',
    emailVerified: true,
  },
  accessToken: 'jwt',
};

const GUEST_STATE: AuthState = {
  status: 'guest',
  user: null,
  accessToken: null,
};

function makeEnvelope(syncStatus: SaveEnvelope['syncStatus'], saveVersion = 2): SaveEnvelope {
  const species = getDefaultPlayableCharacter();
  const profile = createPlayerCharacterProfile({
    name: 'Lira',
    gender: 'femenino',
    speciesId: species.id,
  });
  return {
    playerId: 'usr-1',
    characterName: 'Lira',
    saveVersion,
    schemaVersion: 1,
    mapId: 'valle-inicial',
    payload: createEmptySavePayload(profile),
    createdAt: '2026-12-16T18:00:00.000Z',
    updatedAt: '2026-12-16T19:00:00.000Z',
    syncStatus,
  };
}

describe('ConnectionHealth — estados del orbe verde/rojo/gris (Web y PC, #018)', () => {
  it('devuelve orbe gris con guardado bloqueado en invitado Web y guardado local permitido en invitado PC', () => {
    const webSnap = computeConnectionHealthSnapshot({
      authState: GUEST_STATE,
      isBrowserOnline: true,
      envelope: makeEnvelope('local-only', 0),
      platform: 'web',
    });

    expect(webSnap.tone).toBe('guest');
    expect(webSnap.canSyncCloud).toBe(false);
    expect(webSnap.isSaveLockedGuest).toBe(true);
    expect(webSnap.autosaveLabel).toMatch(/Requiere cuenta/i);

    const pcSnap = computeConnectionHealthSnapshot({
      authState: GUEST_STATE,
      isBrowserOnline: true,
      envelope: makeEnvelope('local-only', 0),
      platform: 'pc',
    });

    expect(pcSnap.tone).toBe('guest');
    expect(pcSnap.canSyncCloud).toBe(false);
    expect(pcSnap.isSaveLockedGuest).toBe(false);
    expect(pcSnap.guidance).toMatch(/tu PC/i);
    expect(pcSnap.guidance).toMatch(/recomendamos/i);
  });

  it('devuelve orbe verde cuando está autenticado y en línea', () => {
    const snap = computeConnectionHealthSnapshot({
      authState: AUTH_STATE,
      isBrowserOnline: true,
      lastCloudSyncFailed: false,
      envelope: makeEnvelope('synced', 5),
      platform: 'web',
    });

    expect(snap.tone).toBe('online');
    expect(snap.saveVersion).toBe(5);
    expect(snap.canSyncCloud).toBe(true);
    expect(snap.autosaveLabel).toMatch(/Activo en la nube/i);
    expect(snap.guidance).toBe(
      'Tu partida está conectada a la nube de Kimawen. Guardamos periódicamente tu partida.'
    );
  });

  it('devuelve orbe rojo en Web sin conexión pidiendo guardar manualmente y no cerrar el navegador', () => {
    const snap = computeConnectionHealthSnapshot({
      authState: AUTH_STATE,
      isBrowserOnline: false,
      envelope: makeEnvelope('dirty', 3),
      platform: 'web',
    });

    expect(snap.tone).toBe('offline');
    expect(snap.platform).toBe('web');
    expect(snap.statusTitle).toBe('Sin Conexión');
    expect(snap.hasPendingLocalChanges).toBe(true);
    expect(snap.guidance).toMatch(/no lo cierres/i);
  });

  it('devuelve orbe rojo en PC sin conexión indicando autoguardado local activo en el sistema', () => {
    const snap = computeConnectionHealthSnapshot({
      authState: AUTH_STATE,
      isBrowserOnline: true,
      lastCloudSyncFailed: true,
      envelope: makeEnvelope('dirty', 3),
      platform: 'pc',
    });

    expect(snap.tone).toBe('offline');
    expect(snap.platform).toBe('pc');
    expect(snap.autosaveLabel).toMatch(/archivo del sistema/i);
    expect(snap.guidance).toMatch(/tu PC/i);
  });

  it('pasa a orbe rojo cuando isServerReachable es false aunque navigator.onLine siga true', () => {
    const snap = computeConnectionHealthSnapshot({
      authState: AUTH_STATE,
      isBrowserOnline: true,
      isServerReachable: false,
      lastCloudSyncFailed: false,
      envelope: makeEnvelope('synced', 4),
      platform: 'web',
    });

    expect(snap.tone).toBe('offline');
    expect(snap.statusTitle).toMatch(/Sin conexión/i);
  });

  it('probeBackendHealth devuelve true ante 200 OK y false ante corte de red o error 5xx', async () => {
    const ok = await probeBackendHealth({
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ status: 'ok' }), { status: 200 })) as typeof fetch,
    });
    expect(ok).toBe(true);

    const networkFail = await probeBackendHealth({
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () => {
        throw new Error('Failed to fetch');
      }) as typeof fetch,
    });
    expect(networkFail).toBe(false);

    const serverDown = await probeBackendHealth({
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () => new Response('down', { status: 503 })) as typeof fetch,
    });
    expect(serverDown).toBe(false);
  });
});
