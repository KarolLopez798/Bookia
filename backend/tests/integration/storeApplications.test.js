// Solicitudes de librería: alta, aprobación, rechazo y asignación de tiendas de V1 (T039, US3)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Store, StoreApplication, User } from '../../src/models/index.js';
import { assignOwner, releaseStoreOwner } from '../../src/services/storeLifecycleService.js';
import { runInTransaction } from '../../src/services/transaction.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createReader,
  createStore,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
const APPLICATION = {
  store_name: 'Librería La Esquina',
  address: 'Calle de ejemplo 5, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–S 9:00–19:00',
  phone: '776 000 0000',
  message: 'Librería familiar desde 1990',
};

let admin;
let adminCookie;
let reader;
let readerCookie;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  admin = await createAdmin();
  adminCookie = await loginAs(app, admin);
  reader = await createReader();
  readerCookie = await loginAs(app, reader);
});
afterAll(stopDb);

const apply = (cookie = readerCookie, body = APPLICATION) =>
  request(app).post('/api/storeApplications').set('Cookie', cookie).send(body);
const decide = (id, action, body = {}) =>
  request(app).post(`/api/storeApplications/${id}/${action}`).set('Cookie', adminCookie).send(body);

describe('POST /api/storeApplications', () => {
  it('crea una solicitud pendiente y no admite una segunda', async () => {
    const res = await apply();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'pending', store_name: APPLICATION.store_name });
    const again = await apply();
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('APPLICATION_PENDING');
  });

  it('valida los campos y rechaza campos desconocidos', async () => {
    const res = await apply(readerCookie, { store_name: '', phone: 'abc', role: 'admin' });
    expect(res.status).toBe(400);
    expect(await StoreApplication.countDocuments()).toBe(0);
  });

  it('el índice único impide dos pendientes aunque lleguen a la vez', async () => {
    const results = await Promise.all([apply(), apply(), apply()]);
    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    expect(results.every((res) => [201, 409].includes(res.status))).toBe(true);
  });
});

describe('aprobar', () => {
  it('convierte la cuenta en librería, crea la tienda y lo audita', async () => {
    const { body: created } = await apply();
    const res = await decide(created.id, 'approve');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'approved', store_id: expect.any(String) });

    const store = await Store.findById(res.body.store_id).lean();
    expect(store).toMatchObject({
      name: APPLICATION.store_name,
      owner_user_id: reader._id,
      status: 'active',
      pickup_window_days: 3,
    });
    expect((await User.findById(reader._id)).role).toBe('store');

    const audit = await AuditLog.find().sort({ created_at: 1, _id: 1 }).lean();
    expect(audit.map((entry) => `${entry.entity_type}/${entry.action}`)).toEqual([
      'store_application/approve',
      'user/role_change',
      'store/create',
    ]);

    // La sesión del lector, ya como librería, ve su tienda en /auth/me y su historial
    const me = await request(app).get('/api/auth/me').set('Cookie', readerCookie);
    expect(me.body).toMatchObject({
      role: 'store',
      store: { name: APPLICATION.store_name, status: 'active' },
    });
    const mine = await request(app).get('/api/storeApplications/mine').set('Cookie', readerCookie);
    expect(mine.body).toHaveLength(1);
  });

  it('no se puede decidir dos veces ni una solicitud inexistente', async () => {
    const { body: created } = await apply();
    await decide(created.id, 'approve');
    const twice = await decide(created.id, 'approve');
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('INVALID_TRANSITION');
    expect((await decide(created.id, 'reject', { reason: 'Tarde' })).status).toBe(409);
    expect((await decide('64b000000000000000000000', 'approve')).status).toBe(404);
    expect(await Store.countDocuments()).toBe(1);
  });
});

describe('rechazar', () => {
  it('exige motivo, lo muestra al lector y le deja volver a solicitar', async () => {
    const { body: created } = await apply();
    expect((await decide(created.id, 'reject')).status).toBe(400);
    const res = await decide(created.id, 'reject', { reason: 'Falta el comprobante de domicilio' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'rejected',
      rejection_reason: 'Falta el comprobante de domicilio',
    });
    expect((await User.findById(reader._id)).role).toBe('user');

    const mine = await request(app).get('/api/storeApplications/mine').set('Cookie', readerCookie);
    expect(mine.body[0]).toMatchObject({
      status: 'rejected',
      rejection_reason: expect.any(String),
    });
    expect((await apply()).status).toBe(201);
    expect(
      await AuditLog.countDocuments({ entity_type: 'store_application', action: 'reject' }),
    ).toBe(1);
  });
});

describe('listado del administrador y control de acceso', () => {
  it('lista con el solicitante y filtra por estado', async () => {
    await apply();
    const res = await request(app)
      .get('/api/storeApplications?status=pending')
      .set('Cookie', adminCookie);
    expect(res.body).toMatchObject({ total: 1 });
    expect(res.body.items[0].user).toEqual({
      id: String(reader._id),
      name: reader.name,
      email: reader.email,
    });
  });

  it('solo un lector solicita y solo el administrador decide', async () => {
    const { body: created } = await apply();
    const { user: owner } = await createStoreOwner();
    const ownerCookie = await loginAs(app, owner);
    expect((await apply(ownerCookie)).status).toBe(403);
    expect((await apply(adminCookie)).status).toBe(403);
    const byReader = await request(app)
      .post(`/api/storeApplications/${created.id}/approve`)
      .set('Cookie', readerCookie);
    expect(byReader.status).toBe(403);
    expect((await request(app).post(`/api/storeApplications/${created.id}/approve`)).status).toBe(
      401,
    );
  });
});

describe('storeLifecycleService', () => {
  it('assignOwner asigna una tienda sin propietario y aprueba la solicitud pendiente', async () => {
    await apply();
    const store = await createStore();
    await runInTransaction((session) => assignOwner(store._id, reader._id, admin._id, session));
    expect((await Store.findById(store._id)).owner_user_id).toEqual(reader._id);
    expect((await User.findById(reader._id)).role).toBe('store');
    const application = await StoreApplication.findOne({ user_id: reader._id }).lean();
    // T112 (decisión del 2026-10-24): la solicitud queda aprobada con la tienda asignada
    expect(application).toMatchObject({ status: 'approved', store_id: store._id });
    expect(
      await AuditLog.countDocuments({ entity_type: 'store_application', action: 'approve' }),
    ).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'assign_owner' })).toBe(1);
  });

  it('assignOwner rechaza tiendas con propietario y cuentas no válidas', async () => {
    const { store: owned } = await createStoreOwner();
    const free = await createStore();
    const assign = (storeId, userId) =>
      runInTransaction((session) => assignOwner(storeId, userId, admin._id, session));
    await expect(assign(owned._id, reader._id)).rejects.toMatchObject({ code: 'STORE_HAS_OWNER' });
    await expect(assign(free._id, admin._id)).rejects.toMatchObject({ status: 400 });
    await expect(assign(free._id, owned.owner_user_id)).rejects.toMatchObject({ status: 400 });
    // Un lector activo sin solicitud pendiente tampoco (T112)
    await expect(assign(free._id, reader._id)).rejects.toMatchObject({ status: 400 });
    expect((await Store.findById(free._id)).owner_user_id).toBeNull();
  });

  it('releaseStoreOwner devuelve el rol de lector al propietario', async () => {
    const { user, store } = await createStoreOwner();
    await runInTransaction((session) => releaseStoreOwner(store, admin._id, session));
    expect((await User.findById(user._id)).role).toBe('user');
  });
});
