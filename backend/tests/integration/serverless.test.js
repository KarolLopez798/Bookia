// Bookia como función de Vercel (V3-R14): petición tal como llega, avisos tras responder, repaso
// diario y cabeceras de vercel.json
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { Notification, OutboundMessage, Reservation } from '../../src/models/index.js';
import { createHandler, restoreUrl } from '../../src/serverless.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const CONFIG = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'));
const tasks = [];
const waitUntil = (promise) => tasks.push(promise);
const settled = () => Promise.all(tasks.splice(0));

/** Como Vercel: reescribe la dirección y añade sus atajos a la petición y a la respuesta. */
function platform(handler) {
  return createServer((req, res) => {
    const [path, query] = req.url.split('?');
    const extra = query ? `&${query}` : '';
    req.url = `/api?__path=${path.slice('/api/'.length)}${extra}`;
    const helper = (target, name, value) =>
      Object.defineProperty(target, name, { value, configurable: true, writable: true });
    for (const name of ['body', 'cookies', 'query']) helper(req, name, undefined);
    for (const name of ['status', 'json', 'send']) helper(res, name, () => res.end('de Vercel'));
    handler(req, res);
  });
}

let server;
beforeAll(async () => {
  await startDb();
  server = platform(createHandler({ waitUntil, connect: async () => {} }));
});
beforeEach(async () => {
  await settled();
  await clearDb();
});
afterAll(async () => {
  await settled();
  await stopDb();
});

describe('restoreUrl', () => {
  it.each([
    ['/api?__path=books/123&q=a%20b', '/api/books/123?q=a+b'],
    ['/api/index?__path=config', '/api/config'],
    ['/api/books?page=2&__path=books', '/api/books?page=2'],
    ['/api/books?q=%C3%B1', '/api/books?q=%C3%B1'],
  ])('%s → %s', (url, expected) => expect(restoreUrl(url)).toBe(expected));
});

describe('la función', () => {
  it('atiende con Express: sesión, cuerpo, parámetros y errores', async () => {
    const reader = await createReader({ name: 'Ana' });
    const cookie = await loginAs(server, reader);
    const me = await request(server).get('/api/auth/me').set('Cookie', cookie);
    expect(me.body.name).toBe('Ana');
    await createBook({ title: 'Aura' });
    const found = await request(server).get('/api/books').query({ q: 'aura', limit: 5 });
    expect(found.body).toMatchObject({ total: 1, limit: 5 });
    expect((await request(server).get('/api/noExiste')).body.error.code).toBe('NOT_FOUND');
  });

  it('el correo de recuperación sale después de responder, sin trabajo periódico', async () => {
    const reader = await createReader();
    const res = await request(server).post('/api/auth/passwordReset').send({ email: reader.email });
    expect(res.status).toBe(202);
    await settled();
    expect((await OutboundMessage.find()).map(({ kind, status }) => [kind, status])).toEqual([
      ['password_reset', 'sent'],
    ]);
  });

  it('una lectura repasa los pendientes como mucho cada 30 segundos', async () => {
    const own = createServer(createHandler({ waitUntil, connect: async () => {} }));
    await request(own).get('/api/config');
    await request(own).get('/api/config');
    expect(tasks).toHaveLength(1);
  });

  it('sin base responde 503, y la siguiente petición lo intenta otra vez', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const connect = vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValue();
    const own = createServer(createHandler({ waitUntil, connect }));
    const res = await request(own).get('/api/config');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('UNAVAILABLE');
    expect((await request(own).get('/api/config')).status).toBe(200);
    expect(connect).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
});

describe('GET /api/cron/daily', () => {
  const daily = (value) => {
    const req = request(server).get(CONFIG.crons[0].path);
    return value ? req.set('Authorization', value) : req;
  };

  it('sin la clave no existe', async () => {
    for (const value of [null, 'Bearer otra', process.env.CRON_SECRET]) {
      expect((await daily(value)).status).toBe(404);
    }
  });

  it('vence las reservas caducadas y envía sus avisos', async () => {
    const { store } = await createStoreOwner();
    const book = await createBook();
    await createOffer({ store, book });
    const reservation = await createReservation({ reader: await createReader(), store, book });
    await Reservation.updateOne({ _id: reservation._id }, { $set: { expires_at: new Date(0) } });
    const res = await daily(`Bearer ${process.env.CRON_SECRET}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reservations: 1, covers: 0, reviews: 0, messages: 2 });
    expect((await Reservation.findById(reservation._id)).status).toBe('expired');
    expect(await Notification.countDocuments()).toBe(2);
  });
});

describe('vercel.json', () => {
  const matching = (path) =>
    CONFIG.headers.filter(({ source }) => new RegExp(`^${source}$`).test(path));

  it('la página lleva las mismas cabeceras de seguridad que la API', async () => {
    const api = await request(createApp()).get('/api/config');
    const [page] = matching('/books/123');
    const names = page.headers.map(({ key }) => key.toLowerCase());
    for (const { key, value } of page.headers) {
      expect(api.headers[key.toLowerCase()], key).toBe(value);
    }
    const security = Object.keys(api.headers).filter((name) =>
      /^(content-security|strict-|x-|referrer|permissions|cross-origin|origin-agent)/.test(name),
    );
    expect(names.sort()).toEqual(security.sort());
    expect(matching('/api/config')).toEqual([]);
  });

  it('las rutas de la aplicación van a la página y las de la API, a la función', () => {
    const target = (path) =>
      CONFIG.rewrites.find(({ source }) => new RegExp(`^${source}$`).test(path))?.destination;
    expect(target('/api/books/1')).toBe('/api?__path=$1');
    for (const path of ['/', '/books/123', '/resetPassword/aB-_9']) {
      expect(target(path)).toBe('/index.html');
    }
    // Un archivo que no existe es un 404, no la página
    expect(target('/assets/viejo-000.js')).toBeUndefined();
  });
});
