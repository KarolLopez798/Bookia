// Administración de librerías (T042, FR-025). Incluye los casos de V1 que siguen vigentes,
// trasladados desde stores.test.js (T105)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  AuditLog,
  Book,
  Notification,
  Store,
  StoreApplication,
  StoreBook,
  User,
} from '../../src/models/index.js';

const APPLICATION = {
  store_name: 'Solicitud de prueba',
  address: 'Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9–19',
  phone: '776 000 0000',
};
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createReader,
  createStore,
  createStoreBook,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let cookie;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createAdmin());
});
afterAll(stopDb);

const api = (method, path = '') => request(app)[method](`/api/stores${path}`).set('Cookie', cookie);

describe('GET /api/stores', () => {
  it('lista con propietario, estado y número de libros, ordenado por nombre', async () => {
    const { user, store } = await createStoreOwner({ store: { name: 'B con dueño' } });
    const legacy = await createStore({ name: 'A de V1' });
    await createStoreBook({ store, book: await createBook() });
    await Store.updateOne({ _id: legacy._id }, { status: 'suspended' });

    const res = await api('get');
    expect(res.body.items.map((item) => item.name)).toEqual(['A de V1', 'B con dueño']);
    expect(res.body.items[1]).toMatchObject({
      owner: { id: String(user._id), name: user.name, email: user.email },
      books: 1,
      status: 'active',
      pickup_window_days: 3,
    });
    expect(res.body.items[0].owner).toBeNull();

    const noOwner = await api('get', '?owner=none');
    expect(noOwner.body.items.map((item) => item.name)).toEqual(['A de V1']);
    const suspended = await api('get', '?status=suspended');
    expect(suspended.body.total).toBe(1);
    expect((await api('get', '?owner=someone')).status).toBe(400);
    expect((await api('get', `/${store._id}`)).body).toMatchObject({
      name: 'B con dueño',
      books: 1,
    });
  });

  it('ya no existen el alta, la edición ni el inventario por /api/stores', async () => {
    const store = await createStore();
    expect((await api('post').send({ name: 'X' })).status).toBe(404);
    expect((await api('patch', `/${store._id}`).send({ name: 'Y' })).status).toBe(404);
    expect((await api('get', `/${store._id}/books`)).status).toBe(404);
  });
});

describe('POST /api/stores/:id/assignOwner', () => {
  it('asigna una tienda de V1 a un lector con solicitud pendiente, que queda aprobada', async () => {
    const store = await createStore({ name: 'Tienda de V1' });
    const reader = await createReader();
    const application = await StoreApplication.create({ ...APPLICATION, user_id: reader._id });
    const res = await api('post', `/${store._id}/assignOwner`).send({
      user_id: String(reader._id),
    });
    expect(res.status).toBe(200);
    expect(res.body.owner).toMatchObject({ id: String(reader._id) });
    // T112: la solicitud se aprueba vinculada a la tienda asignada y el lector recibe el aviso
    expect(await StoreApplication.findById(application._id).lean()).toMatchObject({
      status: 'approved',
      store_id: store._id,
    });
    expect(
      await Notification.countDocuments({ user_id: reader._id, type: 'application_approved' }),
    ).toBe(1);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Cookie', await loginAs(app, reader));
    expect(me.body).toMatchObject({ role: 'store', store: { name: 'Tienda de V1' } });
  });

  it('rechaza con 400 a un lector sin solicitud pendiente (T112)', async () => {
    const store = await createStore();
    const reader = await createReader();
    const res = await api('post', `/${store._id}/assignOwner`).send({
      user_id: String(reader._id),
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('user_id');
    expect((await Store.findById(store._id)).owner_user_id).toBeNull();
    expect((await User.findById(reader._id)).role).toBe('user');
  });

  it('responde 409 STORE_HAS_OWNER y valida el cuerpo', async () => {
    const { store } = await createStoreOwner();
    const reader = await createReader();
    const res = await api('post', `/${store._id}/assignOwner`).send({
      user_id: String(reader._id),
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STORE_HAS_OWNER');
    expect((await api('post', `/${store._id}/assignOwner`).send({})).status).toBe(400);
  });
});

describe('DELETE /api/stores/:id', () => {
  it('borra sus ofertas pero no los libros, y el propietario vuelve a ser lector', async () => {
    const { user, store } = await createStoreOwner();
    const book = await createBook();
    await createStoreBook({ store, book });
    expect((await api('get', `/${store._id}/deletionImpact`)).body).toEqual({
      books: 1,
      active_reservations: 0,
      pending_reservations: 0,
    });
    expect((await api('delete', `/${store._id}`)).status).toBe(204);
    expect(await StoreBook.countDocuments()).toBe(0);
    expect(await Book.countDocuments()).toBe(1);
    expect((await User.findById(user._id)).role).toBe('user');
    expect(await AuditLog.countDocuments({ entity_type: 'store', action: 'delete' })).toBe(1);
    expect(await AuditLog.countDocuments({ entity_type: 'user', action: 'role_change' })).toBe(1);
    expect((await api('get', `/${store._id}`)).status).toBe(404);
  });
});
