// Cabeceras de seguridad y SPA servida por Express (V3 T063; FR-039)
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { startDb, stopDb } from '../helpers/db.js';

let directory;
let app;

beforeAll(async () => {
  await startDb();
  directory = mkdtempSync(path.join(tmpdir(), 'bookia-spa-'));
  mkdirSync(path.join(directory, 'assets'));
  writeFileSync(path.join(directory, 'index.html'), '<!doctype html><title>Bookia</title>');
  writeFileSync(path.join(directory, 'sw.js'), '// service worker');
  writeFileSync(path.join(directory, 'assets', 'index-abc123.js'), '// aplicación');
  app = createApp({ spaDirectory: directory });
});
afterAll(async () => {
  rmSync(directory, { recursive: true, force: true });
  await stopDb();
});

const EXPECTED = {
  'strict-transport-security': /max-age=31536000/,
  'x-content-type-options': /^nosniff$/,
  'x-frame-options': /^DENY$/,
  'referrer-policy': /^no-referrer$/,
  'permissions-policy': /camera=\(\).*geolocation=\(\).*microphone=\(\).*payment=\(\)/,
  'cross-origin-opener-policy': /^same-origin$/,
  'cross-origin-resource-policy': /^same-origin$/,
};
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "worker-src 'self'",
  "base-uri 'self'",
];

describe.each([
  ['la página', '/', 200],
  ['una ruta de la aplicación', '/books/123', 200],
  ['un archivo', '/assets/index-abc123.js', 200],
  ['la API', '/api/config', 200],
  ['un error de la API', '/api/noExiste', 404],
  ['una petición sin sesión', '/api/auth/me', 401],
])('%s', (_name, url, status) => {
  it('lleva todas las cabeceras', async () => {
    const res = await request(app).get(url);
    expect(res.status).toBe(status);
    for (const [name, pattern] of Object.entries(EXPECTED)) {
      expect(res.headers[name], name).toMatch(pattern);
    }
    const policy = res.headers['content-security-policy'].split(';');
    for (const directive of CSP) expect(policy).toContain(directive);
    expect(res.headers).not.toHaveProperty('x-powered-by');
  });
});

describe('cachés', () => {
  const cacheOf = async (url) => (await request(app).get(url)).headers['cache-control'];

  it('la API no se guarda; los archivos con huella, un año; la página se comprueba siempre', async () => {
    expect(await cacheOf('/api/config')).toBe('no-store');
    expect(await cacheOf('/api/auth/me')).toBe('no-store');
    expect(await cacheOf('/assets/index-abc123.js')).toBe('public, max-age=31536000, immutable');
    for (const url of ['/', '/index.html', '/sw.js', '/me/reviews']) {
      expect(await cacheOf(url)).toBe('no-cache');
    }
  });
});

describe('la SPA', () => {
  it('no responde a rutas de la API, a archivos que no existen ni a escrituras', async () => {
    for (const url of ['/api', '/api/noExiste', '/assets/viejo-000.js', '/robots.txt']) {
      const res = await request(app).get(url);
      expect(res.status, url).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    expect((await request(app).post('/books/123')).status).toBe(404);
    expect((await request(app).get('/..%2f..%2fpackage.json')).status).not.toBe(200);
  });

  it('sin carpeta de la SPA, solo hay API', async () => {
    expect((await request(createApp()).get('/')).status).toBe(404);
  });
});
