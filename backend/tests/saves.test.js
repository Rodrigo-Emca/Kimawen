import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createAppServer } from '../src/app.js';
import { loadConfig } from '../src/config/index.js';
import { extractBearerToken } from '../src/modules/auth/auth.middleware.js';
import {
  MemorySavesRepository,
  PostgresSavesRepository,
} from '../src/modules/saves/saves.repository.js';
import { MemoryWorldRepository } from '../src/modules/world/world.repository.js';

function buildSamplePayload(name = 'Lira del Valle', x = 12.5, z = 18.25) {
  return {
    schemaVersion: 1,
    character: {
      name,
      gender: 'femenino',
      speciesId: 'vulpes-cervus',
      createdAt: '2026-12-16T18:00:00.000Z',
    },
    location: {
      mapId: 'valle-inicial',
      x,
      z,
      facingRad: 0.5,
    },
    inventory: {
      equippedIds: { body: 'body-linen-tunic', bag: 'bag-traveler-basic' },
      bagItemIds: ['feet-explorer-boots'],
      chests: {},
    },
    economy: { coins: 0 },
    world: {
      currentSettlementId: null,
      unlockedRegionIds: ['reg-valle'],
      discoveredSettlementIds: ['set-pueblo-inicial'],
      mentionedSettlementIds: [],
      customMarkers: [],
    },
    homestead: {
      mapId: 'valle-inicial',
      tileOverrides: [],
      placedObjects: [],
      removedObjectIds: [],
      crops: [],
    },
    quests: {
      active: {},
      completed: [],
    },
    worldFlags: {},
  };
}

describe('Módulo de Guardado de Partidas y Unicidad Global de Nombres (#018)', () => {
  let server;
  let baseUrl;
  let savesRepo;

  before(async () => {
    const config = loadConfig({}, { loadDotEnv: false });
    savesRepo = new MemorySavesRepository();
    const authVerifier = async (req) => {
      const token = extractBearerToken(req);
      if (token === 'token-alice') {
        return {
          authenticated: true,
          user: {
            id: 'usr-alice',
            email: 'alice@kimawen.app',
            name: 'Alice',
            emailVerified: true,
          },
        };
      }
      if (token === 'token-bob') {
        return {
          authenticated: true,
          user: {
            id: 'usr-bob',
            email: 'bob@kimawen.app',
            name: 'Bob',
            emailVerified: true,
          },
        };
      }
      return {
        authenticated: false,
        statusCode: 401,
        message: 'Se requiere iniciar sesión.',
      };
    };

    server = createAppServer({
      config,
      worldRepository: new MemoryWorldRepository(null),
      savesRepository: savesRepo,
      authVerifier,
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /api/saves rechaza sin credenciales (401) y responde hasSave:false cuando no hay partida', async () => {
    const unauth = await fetch(`${baseUrl}/api/saves`);
    assert.equal(unauth.status, 401);

    const res = await fetch(`${baseUrl}/api/saves`, {
      headers: { Authorization: 'Bearer token-alice' },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.hasSave, false);
    assert.equal(body.save, null);
  });

  it('PUT /api/saves crea v1, actualiza a v2 y devuelve 409 SAVE_CONFLICT ante expectedVersion desactualizado', async () => {
    const createRes = await fetch(`${baseUrl}/api/saves`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-alice',
      },
      body: JSON.stringify({
        expectedVersion: 0,
        schemaVersion: 1,
        mapId: 'valle-inicial',
        payload: buildSamplePayload('Lira del Valle', 10, 14),
      }),
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.equal(created.save.saveVersion, 1);
    assert.equal(created.save.characterName, 'Lira del Valle');
    assert.equal(created.save.characterNameNormalized, 'lira del valle');

    // Actualización correcta con expectedVersion: 1 -> 2
    const updateRes = await fetch(`${baseUrl}/api/saves`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-alice',
      },
      body: JSON.stringify({
        expectedVersion: 1,
        schemaVersion: 1,
        mapId: 'valle-inicial',
        payload: buildSamplePayload('Lira del Valle', 22.5, 31),
      }),
    });
    assert.equal(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.equal(updated.save.saveVersion, 2);
    assert.equal(updated.save.payload.location.x, 22.5);

    // Otro dispositivo intenta guardar creyendo que está en v1 -> 409 SAVE_CONFLICT con serverSave
    const conflictRes = await fetch(`${baseUrl}/api/saves`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-alice',
      },
      body: JSON.stringify({
        expectedVersion: 1,
        schemaVersion: 1,
        mapId: 'valle-inicial',
        payload: buildSamplePayload('Lira del Valle', 5, 5),
      }),
    });
    assert.equal(conflictRes.status, 409);
    const conflictBody = await conflictRes.json();
    assert.equal(conflictBody.code, 'SAVE_CONFLICT');
    assert.equal(conflictBody.serverSave.saveVersion, 2);
    assert.equal(conflictBody.serverSave.payload.location.x, 22.5);

    // Resolución forzada (usuario eligió "Conservar versión local") -> v3
    const forceRes = await fetch(`${baseUrl}/api/saves`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-alice',
      },
      body: JSON.stringify({
        expectedVersion: 1,
        forceOverwrite: true,
        schemaVersion: 1,
        mapId: 'valle-inicial',
        payload: buildSamplePayload('Lira del Valle', 5, 5),
      }),
    });
    assert.equal(forceRes.status, 200);
    const forced = await forceRes.json();
    assert.equal(forced.save.saveVersion, 3);
    assert.equal(forced.save.payload.location.x, 5);
  });

  it('valida unicidad global insensible a mayúsculas en /api/characters/check-name y /api/saves', async () => {
    // Formato inválido -> 400
    const badFormat = await fetch(`${baseUrl}/api/characters/check-name?name=ab`);
    assert.equal(badFormat.status, 400);
    const badBody = await badFormat.json();
    assert.equal(badBody.valid, false);
    assert.equal(badBody.code, 'too-short');

    // Nombre reservado -> 400
    const reserved = await fetch(`${baseUrl}/api/characters/check-name?name=Kimawen`);
    assert.equal(reserved.status, 400);
    const reservedBody = await reserved.json();
    assert.equal(reservedBody.code, 'reserved');

    // Bob (o invitado) consulta el nombre de Alice con otra capitalización -> taken
    const takenGuest = await fetch(
      `${baseUrl}/api/characters/check-name?name=${encodeURIComponent('LIRA DEL VALLE')}`
    );
    assert.equal(takenGuest.status, 200);
    const takenBody = await takenGuest.json();
    assert.equal(takenBody.available, false);
    assert.equal(takenBody.code, 'taken');

    // Alice consulta su PROPIO nombre -> available: true
    const ownCheck = await fetch(
      `${baseUrl}/api/characters/check-name?name=${encodeURIComponent('Lira del Valle')}`,
      { headers: { Authorization: 'Bearer token-alice' } }
    );
    assert.equal(ownCheck.status, 200);
    const ownBody = await ownCheck.json();
    assert.equal(ownBody.available, true);

    // Bob intenta guardar una partida con el nombre de Alice -> 409 NAME_TAKEN
    const bobConflict = await fetch(`${baseUrl}/api/saves`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-bob',
      },
      body: JSON.stringify({
        expectedVersion: 0,
        payload: buildSamplePayload('lira   del   VALLE'),
      }),
    });
    assert.equal(bobConflict.status, 409);
    const bobConflictBody = await bobConflict.json();
    assert.equal(bobConflictBody.code, 'NAME_TAKEN');
  });

  it('DELETE /api/saves elimina la partida y libera el nombre de personaje globalmente', async () => {
    const delRes = await fetch(`${baseUrl}/api/saves`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-alice' },
    });
    assert.equal(delRes.status, 200);
    const delBody = await delRes.json();
    assert.equal(delBody.deleted, true);

    // Ahora el nombre quedó libre para Bob
    const checkAfter = await fetch(
      `${baseUrl}/api/characters/check-name?name=${encodeURIComponent('Lira del Valle')}`
    );
    assert.equal(checkAfter.status, 200);
    const checkBody = await checkAfter.json();
    assert.equal(checkBody.available, true);

    const bobSave = await fetch(`${baseUrl}/api/saves`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-bob',
      },
      body: JSON.stringify({
        expectedVersion: 0,
        payload: buildSamplePayload('Lira del Valle'),
      }),
    });
    assert.equal(bobSave.status, 200);
  });

  it('PostgresSavesRepository ejecuta transacción segura y mapea error 23505 a 409 NAME_TAKEN', async () => {
    const queries = [];
    const mockClient = {
      async query(sql, params) {
        queries.push({ sql: sql.trim(), params });
        if (sql.includes('FOR UPDATE')) {
          return { rows: [] };
        }
        if (sql.includes('player_id <> $2')) {
          return { rows: [] };
        }
        if (sql.includes('INSERT INTO "public"."saves"')) {
          const dupErr = new Error('duplicate key value violates unique constraint');
          dupErr.code = '23505';
          throw dupErr;
        }
        return { rows: [] };
      },
      release() {},
    };
    const mockPool = {
      async connect() {
        return mockClient;
      },
    };

    const pgRepo = new PostgresSavesRepository(mockPool, 'public');
    await assert.rejects(
      () =>
        pgRepo.upsertSave({
          playerId: 'usr-race',
          playerEmail: 'race@kimawen.app',
          playerDisplayName: 'Race',
          characterName: 'Brisa',
          characterNameNormalized: 'brisa',
          expectedVersion: 0,
          payload: buildSamplePayload('Brisa'),
        }),
      (err) => err?.statusCode === 409 && err?.code === 'NAME_TAKEN'
    );

    assert.equal(queries[0].sql, 'BEGIN');
    assert.match(queries[1].sql, /INSERT INTO "public"\."players"/);
    assert.ok(queries.some((q) => q.sql === 'ROLLBACK'));
  });
});
