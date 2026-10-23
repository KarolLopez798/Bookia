// Notificaciones internas (T059; FR-034 y FR-035, research V2-R9): se crean en cada transición,
// cuentan las no leídas y cada cuenta ve solo las suyas
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Notification, StoreApplication } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStore,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let reader;
let readerCookie;
let owner;
let ownerCookie;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  reader = await createReader();
  readerCookie = await loginAs(app, reader);
  owner = await createStoreOwner({ store: { name: 'La Esquina' } });
  ownerCookie = await loginAs(app, owner.user);
  book = await createBook({ title: 'Aura' });
  await createOffer({ store: owner.store, book, stock: 3 });
});
afterAll(stopDb);

const typesOf = async (user) =>
  (await Notification.find({ user_id: user._id }).sort({ created_at: 1, _id: 1 }).lean()).map(
    (notice) => notice.type,
  );
const storePost = (reservation, action, body) =>
  request(app)
    .post(`/api/myStore/reservations/${reservation._id}/${action}`)
    .set('Cookie', ownerCookie)
    .send(body);
const reserve = () =>
  request(app)
    .post('/api/reservations')
    .set('Cookie', readerCookie)
    .send({ book_id: String(book._id), store_id: String(owner.store._id) });

describe('avisos de cada transición (data-model.md § Transiciones)', () => {
  it('solicitud, aceptación, recogida y cancelaciones', async () => {
    const { body: first } = await reserve();
    expect(await typesOf(owner.user)).toEqual(['reservation_requested']);
    await storePost({ _id: first.id }, 'accept');
    expect(await typesOf(reader)).toEqual(['reservation_accepted']);
    await storePost({ _id: first.id }, 'pickup');
    // La recogida no avisa a nadie (data-model.md)
    expect(await typesOf(reader)).toEqual(['reservation_accepted']);

    const { body: second } = await reserve();
    await request(app).post(`/api/reservations/${second.id}/cancel`).set('Cookie', readerCookie);
    expect(await typesOf(owner.user)).toEqual([
      'reservation_requested',
      'reservation_requested',
      'reservation_cancelled',
    ]);

    const { body: third } = await reserve();
    await storePost({ _id: third.id }, 'accept');
    await storePost({ _id: third.id }, 'cancel', { note: 'Ejemplar dañado' });
    const { body: fourth } = await reserve();
    await storePost({ _id: fourth.id }, 'reject');
    expect(await typesOf(reader)).toEqual([
      'reservation_accepted',
      'reservation_accepted',
      'reservation_cancelled',
      'reservation_rejected',
    ]);
    const cancelled = await Notification.findOne({
      type: 'reservation_cancelled',
      user_id: reader._id,
    });
    expect(cancelled.message).toContain('Ejemplar dañado');
    expect(cancelled).toMatchObject({ link: '/me/reservations', entity_type: 'reservation' });
  });

  it('una tienda de V1 sin propietario no genera avisos de librería', async () => {
    const legacy = await createStore();
    await createOffer({ store: legacy, book });
    const res = await request(app)
      .post('/api/reservations')
      .set('Cookie', readerCookie)
      .send({ book_id: String(book._id), store_id: String(legacy._id) });
    expect(res.status).toBe(201);
    expect(await Notification.countDocuments()).toBe(0);
  });

  it('aprobación y rechazo de solicitudes de librería', async () => {
    const admin = await createAdmin();
    const adminCookie = await loginAs(app, admin);
    const applicant = await createReader();
    const rejected = await createReader();
    const input = { address: 'Centro', opening_hours: 'L–V', phone: '776 000 0000' };
    const [toApprove, toReject] = await StoreApplication.create([
      { ...input, user_id: applicant._id, store_name: 'Nueva' },
      { ...input, user_id: rejected._id, store_name: 'Otra' },
    ]);
    await request(app)
      .post(`/api/storeApplications/${toApprove._id}/approve`)
      .set('Cookie', adminCookie);
    await request(app)
      .post(`/api/storeApplications/${toReject._id}/reject`)
      .set('Cookie', adminCookie)
      .send({ reason: 'Falta el horario completo' });
    const approved = await Notification.findOne({ user_id: applicant._id }).lean();
    expect(approved).toMatchObject({ type: 'application_approved', link: '/store' });
    const refused = await Notification.findOne({ user_id: rejected._id }).lean();
    expect(refused).toMatchObject({ type: 'application_rejected', link: '/me/storeApplication' });
    expect(refused.message).toContain('Falta el horario completo');
  });
});

describe('/api/notifications', () => {
  const api = (method, path = '', cookie = readerCookie) =>
    request(app)[method](`/api/notifications${path}`).set('Cookie', cookie);

  it('lista las propias, cuenta las no leídas y las marca como leídas', async () => {
    await createReservation({ reader, store: owner.store, book, status: 'accepted' });
    const other = await createBook();
    await createOffer({ store: owner.store, book: other });
    const pending = await createReservation({ reader, store: owner.store, book: other });
    await storePost(pending, 'reject', { note: 'No hay' });
    const [accepted] = await Notification.create([
      {
        user_id: reader._id,
        type: 'reservation_accepted',
        message: 'Aviso más antiguo',
        link: '/me/reservations',
        created_at: new Date(Date.now() - 60000),
      },
    ]);

    const list = await api('get');
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(2);
    expect(list.body.items[0]).toEqual({
      id: expect.any(String),
      type: 'reservation_rejected',
      message: expect.stringContaining('No hay'),
      link: '/me/reservations',
      read_at: null,
      created_at: expect.any(String),
    });
    expect(list.body.items[1].id).toBe(String(accepted._id));
    expect((await api('get', '/unreadCount')).body).toEqual({ count: 2 });

    expect((await api('post', `/${accepted._id}/read`)).status).toBe(204);
    expect((await api('post', `/${accepted._id}/read`)).status).toBe(204);
    expect((await api('get', '/unreadCount')).body).toEqual({ count: 1 });
    expect((await api('post', '/readAll')).status).toBe(204);
    expect((await api('get', '/unreadCount')).body).toEqual({ count: 0 });
    const read = await api('get');
    expect(read.body.items.every((item) => item.read_at !== null)).toBe(true);
  });

  it('nadie ve ni marca las notificaciones de otra cuenta', async () => {
    const [foreign] = await Notification.create([
      { user_id: owner.user._id, type: 'reservation_requested', message: 'Para la librería' },
    ]);
    expect((await api('get')).body.total).toBe(0);
    expect((await api('get', '/unreadCount')).body).toEqual({ count: 0 });
    expect((await api('post', `/${foreign._id}/read`)).status).toBe(404);
    await api('post', '/readAll');
    expect((await Notification.findById(foreign._id)).read_at).toBeNull();
    expect((await api('get', '', ownerCookie)).body.total).toBe(1);
    expect((await api('post', '/x/read')).status).toBe(400);
  });
});
