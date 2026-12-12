import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import vercelHandler from '../api/index.js';
import { createAppServer } from '../src/app.js';
import { loadConfig } from '../src/config/index.js';

describe('API HTTP modular de Kimawen-Backend', () => {
  let server;
  let baseUrl;

  before(async () => {
    const config = { ...loadConfig({}, { loadDotEnv: false }), host: '127.0.0.1', port: 0 };
    server = createAppServer({ config });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET / responde 200 con metadatos del servicio y endpoints disponibles', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'kimawen-backend');
    assert.ok(Array.isArray(data.endpoints));
    assert.ok(data.endpoints.includes('/api/health'));
  });

  it('GET /api/health responde 200 con versión, servicio, schema y estado ok', async () => {
    const expectedVersion = loadConfig({}, { loadDotEnv: false }).version;
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'kimawen-backend');
    assert.equal(data.version, expectedVersion);
    assert.equal(data.schema, 'dev');
  });

  it('devuelve 404 en rutas desconocidas', async () => {
    const res = await fetch(`${baseUrl}/api/no-existe`);
    assert.equal(res.status, 404);
  });

  it('el adaptador serverless de Vercel (api/index.js) atiende GET /api/health', async () => {
    let statusCode = 0;
    let headers = {};
    let body = '';

    const fakeReq = {
      method: 'GET',
      url: '/api/health',
      headers: { host: 'kimawen-api.vercel.app' },
    };
    const fakeRes = {
      writeHead(code, hdrs) {
        statusCode = code;
        headers = hdrs;
      },
      end(chunk = '') {
        body += chunk;
      },
    };

    await vercelHandler(fakeReq, fakeRes);
    assert.equal(statusCode, 200);
    assert.match(headers['Content-Type'] ?? '', /application\/json/);
    const data = JSON.parse(body);
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'kimawen-backend');
  });
});
