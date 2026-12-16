import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createAppServer } from '../src/app.js';
import { loadConfig } from '../src/config/index.js';
import {
  createAmplifyAuthVerifier,
  extractBearerToken,
  normalizeAuthUser,
} from '../src/modules/auth/auth.middleware.js';
import {
  createAmplifyAccountDeleter,
  isValidDeleteConfirmation,
} from '../src/modules/auth/auth.service.js';
import { MemoryWorldRepository } from '../src/modules/world/world.repository.js';

describe('Módulo de autenticación Amplify Gen 3 (backend)', () => {
  it('extrae correctamente Bearer tokens y normaliza usuarios', () => {
    assert.equal(extractBearerToken({ headers: { authorization: 'Bearer abc.def.ghi' } }), 'abc.def.ghi');
    assert.equal(extractBearerToken({ headers: { authorization: 'Basic 123' } }), null);
    assert.equal(extractBearerToken({ headers: {} }), null);

    assert.deepEqual(
      normalizeAuthUser({
        id: 'usr-1',
        email: 'player@kimawen.app',
        name: '',
        emailVerified: true,
      }),
      {
        id: 'usr-1',
        email: 'player@kimawen.app',
        name: 'player',
        emailVerified: true,
      }
    );
    assert.equal(normalizeAuthUser(null), null);
  });

  it('valida Bearer JWT contra /auth/get-session con apikey y origin del backend', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        async json() {
          return {
            user: {
              id: 'usr-99',
              email: 'viajero@kimawen.app',
              name: 'Viajero',
              emailVerified: true,
            },
          };
        },
      };
    };

    const config = loadConfig(
      {
        AMPLIFY_BACKEND_URL: 'https://kimawen.backend.amplify.app',
        AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'hpk_test_key',
      },
      { loadDotEnv: false }
    );
    const verifier = createAmplifyAuthVerifier(config, { fetchImpl: mockFetch });
    const res = await verifier(
      { headers: { authorization: 'Bearer jwt-valido' } },
      {}
    );

    assert.equal(res.authenticated, true);
    assert.equal(res.user.id, 'usr-99');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://kimawen.backend.amplify.app/auth/get-session');
    assert.equal(calls[0].init.headers.apikey, 'hpk_test_key');
    assert.equal(calls[0].init.headers.origin, 'https://kimawen.backend.amplify.app');
  });

  it('valida confirmación ELIMINAR y borra registros de BD + usuario Amplify en createAmplifyAccountDeleter', async () => {
    assert.equal(isValidDeleteConfirmation('ELIMINAR'), true);
    assert.equal(isValidDeleteConfirmation(' eliminar '), true);
    assert.equal(isValidDeleteConfirmation('borrar'), false);
    assert.equal(isValidDeleteConfirmation(''), false);

    const sqlCalls = [];
    const mockPool = {
      async query(sql, params) {
        sqlCalls.push({ sql, params });
        return { rows: [] };
      },
    };
    const deletedUsers = [];
    const mockAdminFactory = (opts) => {
      assert.equal(opts.baseUrl, 'https://kimawen.backend.amplify.app/auth');
      return {
        async deleteUser({ userId }) {
          deletedUsers.push(userId);
          return { data: { success: true }, error: null };
        },
      };
    };

    const config = loadConfig(
      {
        AMPLIFY_BACKEND_URL: 'https://kimawen.backend.amplify.app',
        AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'hpk_test_key',
        DB_SCHEMA: 'public',
      },
      { loadDotEnv: false }
    );
    const deleter = createAmplifyAccountDeleter({
      config,
      dbPool: mockPool,
      adminFactory: mockAdminFactory,
    });
    const res = await deleter({ user: { id: 'usr-del-1' } });
    assert.equal(res.deleted, true);
    assert.equal(sqlCalls.length, 3);
    assert.match(sqlCalls[0].sql, /"public"\."saves"/);
    assert.match(sqlCalls[2].sql, /"public"\."players"/);
    assert.deepEqual(deletedUsers, ['usr-del-1']);
  });

  describe('Endpoints HTTP /api/auth/status y /api/me', () => {
    let server;
    let baseUrl;
    const deletedIds = [];

    before(async () => {
      const config = loadConfig({}, { loadDotEnv: false });
      const authVerifier = async (req) => {
        const token = extractBearerToken(req);
        if (token === 'token-valido') {
          return {
            authenticated: true,
            user: {
              id: 'usr-7',
              email: 'kimawen.studio@gmail.com',
              name: 'Rodrigo',
              emailVerified: true,
            },
          };
        }
        return {
          authenticated: false,
          statusCode: 401,
          message: 'Tu sesión no es válida o expiró.',
        };
      };

      server = createAppServer({
        config,
        worldRepository: new MemoryWorldRepository(null),
        authVerifier,
        accountDeleter: async ({ user }) => {
          deletedIds.push(user.id);
          return { deleted: true, userId: user.id };
        },
      });

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
    });

    after(async () => {
      await new Promise((resolve) => server.close(resolve));
    });

    it('GET /api/auth/status responde 200 sin filtrar claves ni secretos', async () => {
      const response = await fetch(`${baseUrl}/api/auth/status`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.authConfigured, true);
      assert.deepEqual(body.providers, ['email', 'google']);
    });

    it('GET /api/me rechaza sin credenciales con 401', async () => {
      const response = await fetch(`${baseUrl}/api/me`);
      assert.equal(response.status, 401);
      const body = await response.json();
      assert.equal(typeof body.error, 'string');
    });

    it('GET /api/me devuelve el usuario autenticado con 200', async () => {
      const response = await fetch(`${baseUrl}/api/me`, {
        headers: { Authorization: 'Bearer token-valido' },
      });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.ok, true);
      assert.equal(body.authenticated, true);
      assert.deepEqual(body.user, {
        id: 'usr-7',
        email: 'kimawen.studio@gmail.com',
        name: 'Rodrigo',
        emailVerified: true,
      });
    });

    it('DELETE /api/me exige autenticación (401) y palabra ELIMINAR (400) antes de borrar (200)', async () => {
      const unauth = await fetch(`${baseUrl}/api/me`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'ELIMINAR' }),
      });
      assert.equal(unauth.status, 401);

      const badConfirm = await fetch(`${baseUrl}/api/me`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-valido',
        },
        body: JSON.stringify({ confirmation: 'NO' }),
      });
      assert.equal(badConfirm.status, 400);

      const ok = await fetch(`${baseUrl}/api/me`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-valido',
        },
        body: JSON.stringify({ confirmation: 'ELIMINAR' }),
      });
      assert.equal(ok.status, 200);
      const body = await ok.json();
      assert.equal(body.ok, true);
      assert.equal(body.deleted, true);
      assert.equal(body.userId, 'usr-7');
      assert.deepEqual(deletedIds, ['usr-7']);
    });
  });

  it('GET /api/me responde 503 cuando Amplify Auth no está configurado en el entorno', async () => {
    const config = loadConfig({}, { loadDotEnv: false });
    const server = createAppServer({
      config,
      worldRepository: new MemoryWorldRepository(null),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/me`);
      assert.equal(response.status, 503);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
