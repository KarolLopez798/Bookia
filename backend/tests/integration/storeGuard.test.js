// Estado de la librería comprobado dentro de la transacción de cada escritura de /myStore
// (correcciones B1 y B3 de la revisión de seguridad de M3). Se llama a los controladores con un
// req.store obsoleto, como si la suspensión o la retirada se hubiera confirmado justo después de
// loadOwnStore y requireActiveStore
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addMyBook,
  removeMyBook,
  updateMyBook,
} from '../../src/controllers/myStoreBooksController.js';
import { updateMyStore } from '../../src/controllers/myStoreController.js';
import {
  acceptReservation,
  cancelReservation,
  pickupReservation,
  rejectReservation,
} from '../../src/controllers/myStoreReservationsController.js';
import { AuditLog, Reservation, Store, StoreBook } from '../../src/models/index.js';
import { lockActiveOwnStore } from '../../src/services/storeGuardService.js';
import { runInTransaction } from '../../src/services/transaction.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStoreOwner,
} from '../helpers/factories.js';

let owner;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  owner = await createStoreOwner({ store: { opening_hours: 'L–V 9–18' } });
  book = await createBook();
});
afterAll(stopDb);

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
// req.store es la copia que cargó loadOwnStore antes del cambio concurrente
const staleReq = (validated) => ({ user: owner.user, store: owner.store, validated });
const suspend = () => Store.updateOne({ _id: owner.store._id }, { status: 'suspended' });
const remove = () => Store.deleteOne({ _id: owner.store._id });

describe('lockActiveOwnStore', () => {
  it('bloquea la tienda activa y distingue la suspendida de la que ya no existe', async () => {
    const before = (await Store.findById(owner.store._id)).updated_at;
    await runInTransaction((session) =>
      lockActiveOwnStore(owner.store._id, owner.user._id, session),
    );
    expect((await Store.findById(owner.store._id)).updated_at.getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    await suspend();
    await expect(
      runInTransaction((session) => lockActiveOwnStore(owner.store._id, owner.user._id, session)),
    ).rejects.toMatchObject({ status: 403, code: 'STORE_SUSPENDED' });
    await remove();
    await expect(
      runInTransaction((session) => lockActiveOwnStore(owner.store._id, owner.user._id, session)),
    ).rejects.toMatchObject({ status: 403, code: 'NO_STORE' });
  });
});

describe('inventario (B1)', () => {
  it('una suspensión posterior a loadOwnStore impide dar de alta, editar y retirar', async () => {
    const other = await createBook();
    await createOffer({ store: owner.store, book: other, stock: 2 });
    await suspend();
    const body = { book_id: String(book._id), stock: 1, store_price_cents: 100 };
    await expect(addMyBook(staleReq({ body }), mockRes())).rejects.toMatchObject({
      code: 'STORE_SUSPENDED',
    });
    const params = { bookId: String(other._id) };
    await expect(
      updateMyBook(staleReq({ params, body: { stock: 5 } }), mockRes()),
    ).rejects.toMatchObject({ code: 'STORE_SUSPENDED' });
    await expect(removeMyBook(staleReq({ params }), mockRes())).rejects.toMatchObject({
      code: 'STORE_SUSPENDED',
    });
    expect(await StoreBook.find({}, { book_id: 1, stock: 1, _id: 0 }).lean()).toEqual([
      { book_id: other._id, stock: 2 },
    ]);
  });

  it('una tienda retirada a la vez no deja ofertas huérfanas (403 NO_STORE)', async () => {
    await remove();
    const body = { book_id: String(book._id), stock: 1, store_price_cents: 100 };
    await expect(addMyBook(staleReq({ body }), mockRes())).rejects.toMatchObject({
      status: 403,
      code: 'NO_STORE',
    });
    expect(await StoreBook.countDocuments()).toBe(0);
  });
});

describe('datos de la librería (B3)', () => {
  it('relee la tienda en la transacción: audita los valores vigentes y responde 403', async () => {
    // Otro cambio confirmado después de cargar req.store
    await Store.updateOne({ _id: owner.store._id }, { opening_hours: 'L–S 8–20' });
    const res = mockRes();
    await updateMyStore(staleReq({ body: { phone: '776 000 0000' } }), res);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      opening_hours: 'L–S 8–20',
      phone: '776 000 0000',
    });
    const [audit] = await AuditLog.find({ entity_type: 'store', action: 'update' }).lean();
    expect(audit.before.opening_hours).toBe('L–S 8–20');

    await suspend();
    await expect(
      updateMyStore(staleReq({ body: { phone: '776 111 1111' } }), mockRes()),
    ).rejects.toMatchObject({ status: 403, code: 'STORE_SUSPENDED' });
    await remove();
    await expect(
      updateMyStore(staleReq({ body: { phone: '776 111 1111' } }), mockRes()),
    ).rejects.toMatchObject({ status: 403, code: 'NO_STORE' });
  });
});

describe('reservas de la librería (B1)', () => {
  it('aceptar, rechazar y cancelar exigen la tienda activa; la recogida no', async () => {
    await createOffer({ store: owner.store, book, stock: 2 });
    const reader = await createReader();
    const pending = await createReservation({ reader, store: owner.store, book });
    const accepted = await createReservation({
      reader: await createReader(),
      store: owner.store,
      book,
      status: 'accepted',
    });
    await suspend();
    const params = (reservation) => ({ id: String(reservation._id) });
    for (const [action, reservation, body] of [
      [acceptReservation, pending, {}],
      [rejectReservation, pending, {}],
      [cancelReservation, accepted, { note: 'No' }],
    ]) {
      await expect(
        action(staleReq({ params: params(reservation), body }), mockRes()),
      ).rejects.toMatchObject({ code: 'STORE_SUSPENDED' });
    }
    expect((await Reservation.findById(pending._id)).status).toBe('pending');
    const res = mockRes();
    await pickupReservation(staleReq({ params: params(accepted) }), res);
    expect(res.json.mock.calls[0][0].status).toBe('picked_up');
  });
});
