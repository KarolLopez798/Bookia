// Nombrar y retirar administradores (V3 T042; FR-023 a FR-025, US6)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  AuditLog,
  Notification,
  Reservation,
  StoreApplication,
  StoreBook,
  User,
} from '../../src/models/index.js';
import { runInTransaction } from '../../src/services/transaction.js';
import { deactivateUser, revokeAdmin } from '../../src/services/userAdminService.js';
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
const MISSING_ID = '0123456789abcdef01234567';
let admin;
let cookie;

const change = (id, action, as = cookie) =>
  request(app).post(`/api/admin/users/${id}/${action}`).set('Cookie', as).send({});
const panel = (as) => request(app).get('/api/admin/users').set('Cookie', as);
const activeAdmins = () => User.countDocuments({ role: 'admin', status: 'active' });

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  admin = await createAdmin();
  cookie = await loginAs(app, admin);
});
afterAll(stopDb);

describe('nombrar administrador', () => {
  it('la lectora entra al panel con la misma sesión, y al retirarle el rol deja de entrar', async () => {
    const reader = await createReader();
    const readerCookie = await loginAs(app, reader);
    expect((await panel(readerCookie)).status).toBe(403);

    const granted = await change(reader._id, 'grantAdmin');
    expect(granted.status).toBe(200);
    expect(granted.body).toMatchObject({ id: String(reader._id), role: 'admin' });
    expect((await panel(readerCookie)).status).toBe(200);

    const revoked = await change(reader._id, 'revokeAdmin');
    expect(revoked.body.role).toBe('user');
    expect((await panel(readerCookie)).status).toBe(403);

    const entries = await AuditLog.find({ action: 'role_change' }).sort({ _id: 1 }).lean();
    expect(entries.map(({ before, after }) => [before.role, after.role])).toEqual([
      ['user', 'admin'],
      ['admin', 'user'],
    ]);
    expect(entries[0]).toMatchObject({ entity_label: reader.email, user_id: admin._id });
  });

  it('cancela sus reservas activas, libera la unidad y rechaza su solicitud de librería', async () => {
    const reader = await createReader();
    const { user: owner, store } = await createStoreOwner();
    const book = await createBook();
    await createOffer({ store, book, stock: 1 });
    await createReservation({ reader, store, book, status: 'accepted' });
    await StoreApplication.create({
      user_id: reader._id,
      store_name: 'Mi librería',
      address: 'Calle 1',
      opening_hours: 'L–V',
      phone: '7760000000',
    });
    expect((await change(reader._id, 'grantAdmin')).status).toBe(200);
    expect(await Reservation.findOne({ user_id: reader._id })).toMatchObject({
      status: 'cancelled',
      close_reason: 'account_role_changed',
    });
    expect((await StoreBook.findOne({ store_id: store._id })).reserved_count).toBe(0);
    expect((await StoreApplication.findOne({ user_id: reader._id })).status).toBe('rejected');
    expect(await Notification.countDocuments({ user_id: owner._id })).toBe(1);
  });

  it('solo vale para un lector activo con el correo confirmado', async () => {
    const { user: owner } = await createStoreOwner();
    const disabled = await createReader({ status: 'disabled' });
    const unverified = await createReader({ email_verified_at: null });
    const codeOf = async (id) => {
      const res = await change(id, 'grantAdmin');
      expect(res.status).toBe(409);
      return res.body.error.code;
    };
    expect(await codeOf(owner._id)).toBe('NOT_A_READER');
    expect(await codeOf(admin._id)).toBe('NOT_A_READER');
    expect(await codeOf(disabled._id)).toBe('ACCOUNT_DISABLED');
    expect(await codeOf(unverified._id)).toBe('EMAIL_NOT_VERIFIED');
    expect((await change(MISSING_ID, 'grantAdmin')).status).toBe(404);
    expect(await activeAdmins()).toBe(1);
  });
});

describe('retirar el rol', () => {
  it('nadie se lo retira al último, ni él mismo, ni a quien no lo tiene', async () => {
    await createAdmin({ status: 'disabled' });
    const own = await change(admin._id, 'revokeAdmin');
    expect(own.status).toBe(409);
    expect(own.body.error.code).toBe('LAST_ADMIN');
    const reader = await createReader();
    expect((await change(reader._id, 'revokeAdmin')).body.error.code).toBe('NOT_AN_ADMIN');
    expect((await change(MISSING_ID, 'revokeAdmin')).status).toBe(404);
  });

  it('retirar y desactivar a la vez a los dos últimos deja siempre uno', async () => {
    const revoke = (target, actor) =>
      runInTransaction((session) => revokeAdmin(target._id, actor._id, session));
    const disable = (target, actor) =>
      runInTransaction((session) => deactivateUser(target._id, { actorId: actor._id }, session));
    for (const second of [revoke, disable, revoke, disable]) {
      await User.deleteMany({});
      const [a, b] = [await createAdmin(), await createAdmin()];
      const results = await Promise.allSettled([revoke(a, b), second(b, a)]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected').reason.code).toBe('LAST_ADMIN');
      expect(await activeAdmins()).toBe(1);
    }
  });
});
