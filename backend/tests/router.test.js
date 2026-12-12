import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Router } from '../src/http/router.js';

describe('Router modular', () => {
  it('registra y resuelve rutas por método y pathname sin distinguir mayúsculas', () => {
    const router = new Router();
    const handler = () => {};
    router.get('/api/ping', handler);

    const found = router.match('get', '/api/ping');
    assert.ok(found);
    assert.equal(found.handler, handler);
    assert.equal(router.match('POST', '/api/ping'), null);
    assert.equal(router.match('GET', '/api/otro'), null);
  });
});
