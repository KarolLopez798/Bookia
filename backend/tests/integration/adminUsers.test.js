// Gestión de usuarios del administrador (V3 T001; FR-001 a FR-005, US1)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  AuditLog,
  Notification,
  Reservation,
  Store,
  StoreApplication,
  StoreBook,
  User,
} from '../../src/models/index.js';
import { runInTransaction } from '../../src/services/transaction.js';
import { deactivateUser } from '../../src/services/userAdminService.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let admin;
let cookie;

const get = (path) => request(app).get(`/api/admin/users${path}`).set('Cookie', cookie);
const post = (path, body = {}, as = cookie) =>
  request(app).post(`/api/admin/users${path}`).set('Cookie', as).send(body);

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  admin = await createAdmin({ name: 'Administradora', email: 'admin@prueba.dev' });
  cookie = await loginAs(app, admin);
});
afterAll(stopDb);

describe('GET /api/admin/users', () => {
  it('lista las cuentas, de la más reciente a la más antigua y sin datos sensibles', async () => {
    const reader = await createReader({ name: 'Ana', email: 'ana@prueba.dev' });
    const res = await get('');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 2, total_pages: 1 });
    expect(res.body.items[0]).toEqual({
      id: String(reader._id),
      name: 'Ana',
      email: 'ana@prueba.dev',
      role: 'user',
      status: 'active',
      email_verified: true,
      created_at: reader.created_at.toISOString(),
    });
  });

  it('busca por nombre o correo sin tildes ni mayúsculas, como texto literal', async () => {
    await createReader({ name: 'José Muñoz', email: 'pepe@prueba.dev' });
    await createReader({ name: 'Otra persona', email: 'jose.otra@prueba.dev' });
    await createReader({ name: 'Nadie', email: 'nadie@prueba.dev' });
    const names = async (q) =>
      (await get(`?q=${encodeURIComponent(q)}`)).body.items.map(({ name }) => name).sort();
    expect(await names('JOSE')).toEqual(['José Muñoz', 'Otra persona']);
    expect(await names('munoz')).toEqual(['José Muñoz']);
    expect(await names('Muñoz')).toEqual(['José Muñoz']);
    expect(await names('.*')).toEqual([]);
  });

  it('filtra por rol y estado, y rechaza valores desconocidos', async () => {
    await createReader({ name: 'Activa' });
    await createReader({ name: 'Apagada', status: 'disabled' });
    const names = (res) => res.body.items.map(({ name }) => name);
    expect(names(await get('?role=user&status=disabled'))).toEqual(['Apagada']);
    expect(names(await get('?role=admin'))).toEqual(['Administradora']);
    expect((await get('?role=root')).status).toBe(400);
  });
});

describe('desactivar a un lector', () => {
  async function seedReader() {
    const reader = await createReader();
    const { user: owner, store } = await createStoreOwner();
    const [first, second] = [await createBook(), await createBook()];
    await createOffer({ store, book: first, stock: 1 });
    await createOffer({ store, book: second, stock: 1 });
    await createReservation({ reader, store, book: first, status: 'accepted' });
    await createReservation({ reader, store, book: second });
    await StoreApplication.create({
      user_id: reader._id,
      store_name: 'Mi librería',
      address: 'Calle 1',
      opening_hours: 'L–V',
      phone: '7760000000',
    });
    return { reader, owner, store, first };
  }

  it('muestra el impacto antes de confirmar', async () => {
    const { reader } = await seedReader();
    const res = await get(`/${reader._id}/deactivationImpact`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ active_reservations: 2, pending_application: true, store: null });
    expect((await get('/0123456789abcdef01234567/deactivationImpact')).status).toBe(404);
  });

  it('cierra su sesión, cancela sus reservas, libera la unidad, rechaza su solicitud y lo audita', async () => {
    const { reader, owner, store, first } = await seedReader();
    const readerCookie = await loginAs(app, reader);
    const res = await post(`/${reader._id}/deactivate`, { reason: 'Suplantación' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: String(reader._id), status: 'disabled' });

    const me = await request(app).get('/api/auth/me').set('Cookie', readerCookie);
    expect(me.status).toBe(401);
    await expect(loginAs(app, reader)).rejects.toThrow('401');

    const reservations = await Reservation.find({ user_id: reader._id });
    expect(reservations).toHaveLength(2);
    for (const reservation of reservations) {
      expect(reservation).toMatchObject({
        status: 'cancelled',
        is_active: false,
        close_reason: 'account_deactivated',
      });
    }
    const offer = await StoreBook.findOne({ store_id: store._id, book_id: first._id });
    expect(offer).toMatchObject({ stock: 1, reserved_count: 0 });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    expect(await StoreApplication.findOne({ user_id: reader._id })).toMatchObject({
      status: 'rejected',
    });
    expect(
      await Notification.countDocuments({ user_id: owner._id, type: 'reservation_cancelled' }),
    ).toBe(2);

    const entry = await AuditLog.findOne({ entity_type: 'user', action: 'status_change' });
    expect(String(entry.user_id)).toBe(String(admin._id));
    expect(entry.entity_label).toBe(reader.email);
    expect(entry.before).toEqual({ status: 'active' });
    expect(entry.after).toEqual({ status: 'disabled', reason: 'Suplantación' });
  });

  it('al reactivarlo vuelve a entrar con su contraseña, sin recuperar las reservas', async () => {
    const { reader } = await seedReader();
    const oldCookie = await loginAs(app, reader);
    await post(`/${reader._id}/deactivate`);
    const res = await post(`/${reader._id}/reactivate`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('active');
    const me = (value) => request(app).get('/api/auth/me').set('Cookie', value);
    expect((await me(oldCookie)).status).toBe(401);
    expect((await me(await loginAs(app, reader))).status).toBe(200);
    expect(await Reservation.countDocuments({ user_id: reader._id, is_active: true })).toBe(0);
  });

  it('rechaza repetir la operación, un motivo largo y una cuenta inexistente', async () => {
    const reader = await createReader();
    expect((await post(`/${reader._id}/reactivate`)).body.error.code).toBe('ALREADY_ACTIVE');
    expect((await post(`/${reader._id}/deactivate`, { reason: 'x'.repeat(301) })).status).toBe(400);
    await post(`/${reader._id}/deactivate`);
    const again = await post(`/${reader._id}/deactivate`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_DISABLED');
    expect((await post('/0123456789abcdef01234567/deactivate')).status).toBe(404);
  });
});

describe('desactivar una cuenta de librería', () => {
  it('suspende su librería con las reglas de V2 y no se puede activar hasta reactivar la cuenta', async () => {
    const { user: owner, store } = await createStoreOwner();
    const [first, second] = [await createBook(), await createBook()];
    await createOffer({ store, book: first });
    await createOffer({ store, book: second });
    const reader = await createReader();
    const pending = await createReservation({ reader, store, book: first });
    const accepted = await createReservation({ reader, store, book: second, status: 'accepted' });

    expect((await get(`/${owner._id}/deactivationImpact`)).body).toEqual({
      active_reservations: 0,
      pending_application: false,
      store: {
        id: String(store._id),
        name: store.name,
        status: 'active',
        pending_reservations: 1,
        accepted_reservations: 1,
      },
    });

    expect((await post(`/${owner._id}/deactivate`)).status).toBe(200);
    expect((await Store.findById(store._id)).status).toBe('suspended');
    expect((await Reservation.findById(pending._id)).status).toBe('rejected');
    expect((await Reservation.findById(accepted._id)).status).toBe('accepted');

    const activate = () =>
      request(app).post(`/api/stores/${store._id}/activate`).set('Cookie', cookie);
    const blocked = await activate();
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('OWNER_DISABLED');
    await post(`/${owner._id}/reactivate`);
    expect((await Store.findById(store._id)).status).toBe('suspended');
    expect((await activate()).status).toBe(200);
  });

  it('una librería ya suspendida no impide desactivar la cuenta', async () => {
    const { user: owner } = await createStoreOwner({ store: { status: 'suspended' } });
    expect((await post(`/${owner._id}/deactivate`)).status).toBe(200);
  });
});

describe('siempre queda un administrador activo (FR-004)', () => {
  it('nadie se desactiva a sí mismo', async () => {
    const res = await post(`/${admin._id}/deactivate`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_DISABLE_SELF');
  });

  it('un administrador puede desactivar a otro', async () => {
    const other = await createAdmin();
    expect((await post(`/${other._id}/deactivate`)).status).toBe(200);
    expect(await User.countDocuments({ role: 'admin', status: 'active' })).toBe(1);
  });

  it('dos que se desactivan a la vez: solo una operación tiene efecto', async () => {
    const other = await createAdmin();
    const otherCookie = await loginAs(app, other);
    const results = await Promise.all([
      post(`/${other._id}/deactivate`),
      post(`/${admin._id}/deactivate`, {}, otherCookie),
    ]);
    const statuses = results.map(({ status }) => status).sort();
    expect(statuses[0]).toBe(200);
    expect([401, 409]).toContain(statuses[1]);
    expect(await User.countDocuments({ role: 'admin', status: 'active' })).toBe(1);
  });

  it('el bloqueo aguanta varias rondas simultáneas sin pasar por la sesión', async () => {
    const disable = (target, actor) =>
      runInTransaction((session) => deactivateUser(target._id, { actorId: actor._id }, session));
    for (let round = 0; round < 5; round += 1) {
      await User.deleteMany({});
      const [a, b] = [await createAdmin(), await createAdmin()];
      const results = await Promise.allSettled([disable(a, b), disable(b, a)]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected').reason.code).toBe('LAST_ADMIN');
      expect(await User.countDocuments({ role: 'admin', status: 'active' })).toBe(1);
    }
  });
});
