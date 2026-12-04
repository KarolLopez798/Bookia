// Solo la aplicación de Bookia usa la API desde un navegador (V3 T062; FR-037 y FR-038, SC-012)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Favorite } from '../../src/models/index.js';
import { allowedOrigins, parseOrigins } from '../../src/utils/origins.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createBook, createReader, loginAs } from '../helpers/factories.js';

const app = createApp();
const OWN = 'https://bookia.test';
const FOREIGN = [
  'https://malo.test',
  'http://bookia.test',
  'https://bookia.test:8443',
  'https://bookia.test.malo.test',
  'https://sub.bookia.test',
  'null',
];
let cookie;
let path;

const put = (headers) => request(app).put(path).set('Cookie', cookie).set(headers);

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createReader());
  path = `/api/favorites/${(await createBook())._id}`;
});
afterAll(stopDb);

describe('escrituras', () => {
  it.each(FOREIGN)('desde %s se rechazan sin efecto, aunque haya sesión', async (origin) => {
    const res = await put({ Origin: origin });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
    expect(res.headers).not.toHaveProperty('access-control-allow-origin');
    expect(await Favorite.countDocuments()).toBe(0);
  });

  it('sin Origin se aceptan, salvo que el navegador diga que vienen de otra web', async () => {
    expect((await put({ 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    expect((await put({})).status).toBe(204);
  });

  it('se rechazan antes de leer el cuerpo', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', FOREIGN[0])
      .set('Content-Type', 'application/json')
      .send('{roto');
    expect(res.status).toBe(403);
  });

  it('desde Bookia funcionan', async () => {
    expect((await put({ Origin: OWN })).status).toBe(204);
    expect(await Favorite.countDocuments()).toBe(1);
  });
});

describe('CORS', () => {
  const get = (origin) => request(app).get('/api/config').set('Origin', origin);

  it('solo autoriza a los orígenes de la lista', async () => {
    const own = await get(OWN);
    expect(own.headers['access-control-allow-origin']).toBe(OWN);
    expect(own.headers['access-control-allow-credentials']).toBe('true');
    expect(own.headers.vary).toMatch(/Origin/);
    for (const origin of FOREIGN) {
      const res = await get(origin);
      const cors = Object.keys(res.headers).filter((name) => name.startsWith('access-control'));
      expect(cors).toEqual([]);
      expect(res.headers.vary).toMatch(/Origin/);
    }
  });

  it('la consulta previa de otra web no autoriza nada', async () => {
    const preflight = (origin) =>
      request(app).options(path).set('Origin', origin).set('Access-Control-Request-Method', 'PUT');
    expect((await preflight(OWN)).headers['access-control-allow-methods']).toMatch(/PUT/);
    const res = await preflight(FOREIGN[0]);
    expect(res.headers).not.toHaveProperty('access-control-allow-methods');
  });
});

describe('configuración', () => {
  it('admite varios orígenes exactos y rechaza comodines, rutas y textos', () => {
    expect(parseOrigins('https://a.mx, http://localhost:8080')).toEqual([
      'https://a.mx',
      'http://localhost:8080',
    ]);
    for (const bad of ['*', 'https://a.mx/', 'https://a.mx/ruta', 'a.mx', 'null', 'ftp://a.mx']) {
      expect(() => parseOrigins(bad)).toThrow(/CORS_ORIGIN/);
    }
    const env = { APP_BASE_URL: 'https://a.mx/inicio', CORS_ORIGIN: ['https://b.mx'] };
    expect(allowedOrigins({ ...env, NODE_ENV: 'production' })).toEqual([
      'https://a.mx',
      'https://b.mx',
    ]);
    expect(allowedOrigins({ ...env, NODE_ENV: 'development' })).toContain('http://localhost:5173');
  });

  it('en producción no arranca sin una dirección https', () => {
    const file = fileURLToPath(new URL('../../src/config/env.js', import.meta.url));
    const start = (extra) =>
      spawnSync(process.execPath, [file], {
        encoding: 'utf8',
        env: { ...process.env, NODE_ENV: 'production', MAIL_TRANSPORT: 'none', ...extra },
      });
    for (const extra of [
      // Vacía para que tampoco la aporte un backend/.env
      { APP_BASE_URL: '' },
      { APP_BASE_URL: 'http://bookia.mx' },
      { APP_BASE_URL: 'https://bookia.mx', CORS_ORIGIN: 'http://otro.mx' },
    ]) {
      const result = start(extra);
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/APP_BASE_URL es obligatoria/);
    }
    expect(start({ APP_BASE_URL: 'https://bookia.mx', CORS_ORIGIN: '' }).status).toBe(0);
  });
});
