// Canales de aviso de la cuenta (V3 T014, FR-007)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { ENV } from '../../src/config/env.js';
import { Notification, PushSubscription } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createAdmin, createReader, loginAs } from '../helpers/factories.js';

const app = createApp();
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
let reader;
let cookie;

const call = (method, path, body, as = cookie) =>
  request(app)[method](`/api/me${path}`).set('Cookie', as).send(body);

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  reader = await createReader();
  cookie = await loginAs(app, reader);
});
afterAll(stopDb);

describe('ajustes', () => {
  it('por defecto, correo activado y ningún navegador', async () => {
    const res = await call('get', '/notificationSettings');
    expect(res.body).toEqual({
      email: true,
      email_available: true,
      push_public_key: ENV.VAPID_PUBLIC_KEY,
      push_subscriptions: [],
    });
  });

  it('apagar y encender el correo', async () => {
    const off = await call('patch', '/notificationSettings', { email: false });
    expect(off.body.email).toBe(false);
    expect((await call('get', '/notificationSettings')).body.email).toBe(false);
    expect((await call('patch', '/notificationSettings', { email: 'no' })).status).toBe(400);
  });
});

describe('navegadores con push', () => {
  it('activarlo dos veces no lo duplica y guarda el navegador', async () => {
    const subscribe = () =>
      call('post', '/pushSubscriptions', { endpoint: ENDPOINT }).set('User-Agent', 'Chrome de Ana');
    const res = await subscribe();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ user_agent: 'Chrome de Ana', endpoint: ENDPOINT });
    await subscribe();
    const { body } = await call('get', '/notificationSettings');
    expect(body.push_subscriptions).toHaveLength(1);
  });

  it('si otra cuenta lo activa en el mismo navegador, pasa a ser suyo', async () => {
    await call('post', '/pushSubscriptions', { endpoint: ENDPOINT });
    const other = await loginAs(app, await createAdmin());
    await call('post', '/pushSubscriptions', { endpoint: ENDPOINT }, other);
    expect((await call('get', '/notificationSettings')).body.push_subscriptions).toEqual([]);
    expect(await PushSubscription.countDocuments()).toBe(1);
  });

  it('rechaza una dirección que no es de un servicio push', async () => {
    const res = await call('post', '/pushSubscriptions', { endpoint: 'https://malo.mx/x' });
    expect(res.status).toBe(400);
    expect(await PushSubscription.countDocuments()).toBe(0);
  });

  it('conserva como mucho 10, los más recientes', async () => {
    for (let n = 0; n < 11; n += 1) {
      await call('post', '/pushSubscriptions', { endpoint: `${ENDPOINT}${n}` });
    }
    expect(await PushSubscription.countDocuments()).toBe(10);
    expect(await PushSubscription.countDocuments({ endpoint: `${ENDPOINT}0` })).toBe(0);
  });

  it('se quita por navegador o por id, y nadie quita el de otra cuenta', async () => {
    const { body } = await call('post', '/pushSubscriptions', { endpoint: ENDPOINT });
    const other = await loginAs(app, await createReader());
    expect((await call('delete', `/pushSubscriptions/${body.id}`, {}, other)).status).toBe(404);
    await call('post', '/pushSubscriptions/unsubscribe', { endpoint: ENDPOINT }, other);
    expect(await PushSubscription.countDocuments()).toBe(1);
    expect((await call('delete', `/pushSubscriptions/${body.id}`)).status).toBe(204);
    const again = await call('post', '/pushSubscriptions/unsubscribe', { endpoint: ENDPOINT });
    expect(again.status).toBe(204);
  });
});

it('GET /notifications?unread=1 devuelve solo las no leídas', async () => {
  const base = { user_id: reader._id, type: 'reservation_accepted' };
  await Notification.create([
    { ...base, message: 'leída', read_at: new Date() },
    { ...base, message: 'nueva' },
  ]);
  const get = (query) => request(app).get(`/api/notifications${query}`).set('Cookie', cookie);
  expect((await get('?unread=1&limit=1')).body.items.map(({ message }) => message)).toEqual([
    'nueva',
  ]);
  expect((await get('')).body.total).toBe(2);
});
