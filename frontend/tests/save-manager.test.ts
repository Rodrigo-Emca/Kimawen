import { describe, expect, it } from 'vitest';
import {
  CharacterNameRegistry,
  createPlayerCharacterProfile,
  getDefaultPlayableCharacter,
} from '../src/core/characters';
import type { AuthState } from '../src/core/services/auth-service';
import type { StorageLike } from '../src/core/types';
import {
  createEmptySavePayload,
  SaveManager,
  type RemoteSaveRecord,
} from '../src/core/save';

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  public setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  public removeItem(key: string): void {
    this.map.delete(key);
  }
}

const AUTH_ALICE: AuthState = {
  status: 'authenticated',
  user: {
    id: 'usr-alice',
    email: 'alice@kimawen.app',
    name: 'Alice',
    emailVerified: true,
  },
  accessToken: 'jwt-alice',
};

const GUEST_STATE: AuthState = {
  status: 'guest',
  user: null,
  accessToken: null,
};

function makePayload(name: string, x = 10, z = 12) {
  const species = getDefaultPlayableCharacter();
  const profile = createPlayerCharacterProfile({
    name,
    gender: 'femenino',
    speciesId: species.id,
  });
  return createEmptySavePayload(profile, {
    mapId: 'valle-inicial',
    location: { x, z, facingRad: 0.4 },
  });
}

describe('SaveManager — guardado local, nube y conflictos 409 (#018)', () => {
  it('en modo invitado Web bloquea el guardado (AUTH_REQUIRED) y no escribe en localStorage; en PC sí guarda en local', async () => {
    const webStorage = new MemoryStorage();
    const session = new MemoryStorage();
    let fetchCalled = false;
    const webManager = new SaveManager({
      storage: webStorage,
      sessionStorage: session,
      platform: 'web',
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () => {
        fetchCalled = true;
        throw new Error('No debería llamar fetch en modo invitado');
      }) as typeof fetch,
    });

    const payload = makePayload('Brisa Local', 8, 9);
    const webSaved = await webManager.saveProgress(payload, GUEST_STATE);
    expect(webSaved.ok).toBe(false);
    if (!webSaved.ok) {
      expect(webSaved.code).toBe('AUTH_REQUIRED');
    }
    expect(webManager.loadLocalEnvelope()).toBeNull();
    expect(fetchCalled).toBe(false);

    // Handoff temporal por sessionStorage para Google OAuth
    webManager.stashPendingPostAuthSave(payload);
    const consumed = webManager.consumePendingPostAuthSave();
    expect(consumed?.character.name).toBe('Brisa Local');
    expect(webManager.consumePendingPostAuthSave()).toBeNull();

    // En la app instalada de PC sí permite guardado local sin cuenta
    const pcStorage = new MemoryStorage();
    const pcManager = new SaveManager({
      storage: pcStorage,
      platform: 'pc',
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () => {
        throw new Error('No debería llamar fetch en modo invitado PC');
      }) as typeof fetch,
    });
    const pcSaved = await pcManager.saveProgress(payload, GUEST_STATE);
    expect(pcSaved.ok).toBe(true);
    if (pcSaved.ok) {
      expect(pcSaved.mode).toBe('local');
      expect(pcSaved.envelope.syncStatus).toBe('local-only');
    }
    expect(pcManager.loadLocalEnvelope()?.characterName).toBe('Brisa Local');
  });

  it('descarga la partida de la nube al iniciar sesión en un dispositivo limpio', async () => {
    const storage = new MemoryStorage();
    const remoteRecord: RemoteSaveRecord = {
      playerId: 'usr-alice',
      characterName: 'Lira',
      saveVersion: 4,
      schemaVersion: 1,
      mapId: 'valle-inicial',
      payload: makePayload('Lira', 31.5, 19.25),
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T18:00:00.000Z',
    };

    const manager = new SaveManager({
      storage,
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ ok: true, hasSave: true, save: remoteRecord }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
    });

    const outcome = await manager.syncOnAuthChange(AUTH_ALICE);
    expect(outcome.kind).toBe('pulled-cloud');
    const local = manager.loadLocalEnvelope();
    expect(local?.saveVersion).toBe(4);
    expect(local?.characterName).toBe('Lira');
    expect(local?.payload.location.x).toBe(31.5);
  });

  it('detecta 409 SAVE_CONFLICT y resuelve eligiendo nube o forzando versión local', async () => {
    const storage = new MemoryStorage();
    const remoteLatest: RemoteSaveRecord = {
      playerId: 'usr-alice',
      characterName: 'Lira',
      saveVersion: 3,
      schemaVersion: 1,
      mapId: 'valle-inicial',
      payload: makePayload('Lira', 40, 42),
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T18:30:00.000Z',
    };

    let putCalls = 0;
    const manager = new SaveManager({
      storage,
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async (_url, init) => {
        putCalls += 1;
        const body = JSON.parse(String(init?.body ?? '{}')) as { forceOverwrite?: boolean };
        if (!body.forceOverwrite) {
          return new Response(
            JSON.stringify({
              error: 'Conflicto de versión',
              code: 'SAVE_CONFLICT',
              serverSave: remoteLatest,
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            ok: true,
            save: {
              ...remoteLatest,
              saveVersion: 4,
              payload: makePayload('Lira', 11, 13),
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    const attempt = await manager.saveProgress(makePayload('Lira', 11, 13), AUTH_ALICE);
    expect(attempt.ok).toBe(false);
    if (!attempt.ok) {
      expect(attempt.code).toBe('SAVE_CONFLICT');
      if (attempt.code === 'SAVE_CONFLICT') {
        expect(attempt.remoteEnvelope?.saveVersion).toBe(3);

        // Opción 1: usar nube
        const cloudWin = await manager.resolveConflict(
          'use-cloud',
          { localEnvelope: attempt.localEnvelope, remoteEnvelope: attempt.remoteEnvelope },
          AUTH_ALICE
        );
        expect(cloudWin.ok).toBe(true);
        expect(manager.loadLocalEnvelope()?.payload.location.x).toBe(40);

        // Opción 2: forzar local
        const localWin = await manager.resolveConflict(
          'use-local',
          { localEnvelope: attempt.localEnvelope, remoteEnvelope: attempt.remoteEnvelope },
          AUTH_ALICE
        );
        expect(localWin.ok).toBe(true);
        expect(putCalls).toBe(2);
        expect(manager.loadLocalEnvelope()?.saveVersion).toBe(4);
        expect(manager.loadLocalEnvelope()?.payload.location.x).toBe(11);
      }
    }
  });

  it('detecta conflicto al iniciar sesión en PC cuando coexisten partida local de invitado y partida previa en nube', async () => {
    const storage = new MemoryStorage();
    const remoteRecord: RemoteSaveRecord = {
      playerId: 'usr-alice',
      characterName: 'Lira Nube',
      saveVersion: 2,
      schemaVersion: 1,
      mapId: 'valle-inicial',
      payload: makePayload('Lira Nube', 20, 20),
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T18:00:00.000Z',
    };

    const manager = new SaveManager({
      storage,
      platform: 'pc',
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () =>
        new Response(JSON.stringify({ ok: true, hasSave: true, save: remoteRecord }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch,
    });

    await manager.saveProgress(makePayload('Invitado Local', 5, 6), GUEST_STATE);
    const outcome = await manager.syncOnAuthChange(AUTH_ALICE);
    expect(outcome.kind).toBe('conflict');
    if (outcome.kind === 'conflict') {
      expect(outcome.localEnvelope.characterName).toBe('Invitado Local');
      expect(outcome.remoteEnvelope.characterName).toBe('Lira Nube');
    }
  });

  it('sube automáticamente una partida local de PC si la cuenta en nube aún no tiene partida', async () => {
    const storage = new MemoryStorage();
    const manager = new SaveManager({
      storage,
      platform: 'pc',
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async (_url, init) => {
        if (init?.method === 'GET') {
          return new Response(JSON.stringify({ ok: true, hasSave: false, save: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { payload: unknown };
        return new Response(
          JSON.stringify({
            ok: true,
            save: {
              playerId: 'usr-alice',
              characterName: 'Viajera',
              saveVersion: 1,
              schemaVersion: 1,
              mapId: 'valle-inicial',
              payload: parsed.payload,
              createdAt: '2026-12-16T18:00:00.000Z',
              updatedAt: '2026-12-16T18:05:00.000Z',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    await manager.saveProgress(makePayload('Viajera', 12, 15), GUEST_STATE);
    const outcome = await manager.syncOnAuthChange(AUTH_ALICE);
    expect(outcome.kind).toBe('uploaded-local');
    expect(manager.loadLocalEnvelope()?.saveVersion).toBe(1);
    expect(manager.loadLocalEnvelope()?.syncStatus).toBe('synced');
  });

  it('DELETE elimina la partida en nube y limpia el almacenamiento local', async () => {
    const storage = new MemoryStorage();
    let deleteCalled = false;
    const manager = new SaveManager({
      storage,
      platform: 'pc',
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async (_url, init) => {
        if (init?.method === 'DELETE') {
          deleteCalled = true;
          return new Response(JSON.stringify({ ok: true, deleted: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ ok: true, hasSave: false, save: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch,
    });

    await manager.saveProgress(makePayload('A Borrar'), GUEST_STATE);
    expect(manager.loadLocalEnvelope()).not.toBeNull();

    const del = await manager.deleteSave(AUTH_ALICE);
    expect(del.ok).toBe(true);
    expect(del.cloudDeleted).toBe(true);
    expect(deleteCalled).toBe(true);
    expect(manager.loadLocalEnvelope()).toBeNull();
  });

  it('CharacterNameRegistry conectado a SaveManager valida unicidad global y degrada limpio sin red', async () => {
    const storage = new MemoryStorage();
    const onlineManager = new SaveManager({
      storage,
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async (url) => {
        const nameParam = new URL(String(url)).searchParams.get('name') ?? '';
        const taken = nameParam.toLowerCase() === 'lira del valle';
        return new Response(
          JSON.stringify({
            ok: true,
            valid: !taken,
            available: !taken,
            code: taken ? 'taken' : 'valid',
            message: taken ? 'Ese nombre ya pertenece a otro viajero.' : 'Nombre disponible.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });

    const registry = new CharacterNameRegistry({
      storage,
      remoteChecker: async (normalized) => {
        const res = await onlineManager.checkRemoteCharacterName(normalized, AUTH_ALICE);
        return res ? res.available : true;
      },
    });

    const takenCheck = await registry.checkAvailability('LIRA DEL VALLE');
    expect(takenCheck.available).toBe(false);
    expect(takenCheck.code).toBe('taken');

    const freeCheck = await registry.checkAvailability('Senda Libre');
    expect(freeCheck.available).toBe(true);

    // Degradación limpia offline
    const offlineManager = new SaveManager({
      storage,
      apiBaseUrl: 'https://kimawen.amplify.app',
      fetchImpl: (async () => {
        throw new Error('Network error');
      }) as typeof fetch,
    });
    const offlineRegistry = new CharacterNameRegistry({
      storage,
      remoteChecker: async (normalized) => {
        const res = await offlineManager.checkRemoteCharacterName(normalized, GUEST_STATE);
        return res ? res.available : true;
      },
    });
    const offlineCheck = await offlineRegistry.checkAvailability('Senda Offline');
    expect(offlineCheck.available).toBe(true);
  });
});
