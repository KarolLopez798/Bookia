// myStoreController y myStoreBooksController con modelos y servicios mockeados (principio VI;
// T042). Incluye los casos unitarios de storeBooksController de V1, trasladados (T105)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/StoreBook.js', () => ({
  StoreBook: { findOne: vi.fn(), findOneAndUpdate: vi.fn() },
  availableOf: (sb) => sb.stock - sb.reserved_count,
  effectivePriceOf: (sb) => sb.store_price_cents,
}));
vi.mock('../../../src/models/Book.js', () => ({
  Book: { findById: vi.fn(() => ({ session: () => ({ lean: async () => ({ title: 'Aura' }) }) })) },
}));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/auditService.js', () => ({ record: vi.fn() }));
vi.mock('../../../src/services/offerStatsService.js', () => ({ refreshBookOffers: vi.fn() }));
vi.mock('../../../src/services/priceReviewService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  cancelOfferReview: vi.fn(),
  requestPriceReview: vi.fn(),
}));
vi.mock('../../../src/models/Reservation.js', () => ({
  Reservation: { countDocuments: vi.fn(() => ({ session: async () => 0 })) },
}));
vi.mock('../../../src/services/storeGuardService.js', () => ({
  lockActiveOwnStore: vi.fn(),
  findActiveOwnStore: vi.fn(),
}));

const { StoreBook } = await import('../../../src/models/StoreBook.js');
const { Reservation } = await import('../../../src/models/Reservation.js');
const guard = await import('../../../src/services/storeGuardService.js');
const { record } = await import('../../../src/services/auditService.js');
const { refreshBookOffers } = await import('../../../src/services/offerStatsService.js');
const { getMyStore, updateMyStore } = await import('../../../src/controllers/myStoreController.js');
const { updateMyBook, removeMyBook } =
  await import('../../../src/controllers/myStoreBooksController.js');

const chain = (value) => ({ session: () => Promise.resolve(value) });
const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
const store = () => ({
  _id: 's1',
  name: 'La Esquina',
  address: 'Centro',
  opening_hours: 'L–V',
  phone: '776',
  status: 'active',
  pickup_window_days: 3,
  set: vi.fn(),
  save: vi.fn(),
  toObject: () => ({ name: 'La Esquina' }),
});
const req = (body = {}) => ({
  user: { _id: 'u1' },
  store: store(),
  validated: { params: { bookId: 'b1' }, body },
});

beforeEach(() => vi.clearAllMocks());

describe('myStoreController', () => {
  it('getMyStore serializa la tienda de la sesión', () => {
    const res = mockRes();
    getMyStore({ store: store() }, res);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      id: 's1',
      status: 'active',
      pickup_window_days: 3,
    });
  });

  it('updateMyStore relee la tienda en la transacción, la guarda y la audita (B3)', async () => {
    const current = store();
    guard.findActiveOwnStore.mockResolvedValue(current);
    const request = req({ pickup_window_days: 5 });
    const res = mockRes();
    await updateMyStore(request, res);
    expect(guard.findActiveOwnStore).toHaveBeenCalledWith('s1', 'u1', 'session');
    expect(current.set).toHaveBeenCalledWith({ pickup_window_days: 5 });
    expect(current.save).toHaveBeenCalledWith({ session: 'session' });
    expect(request.store.save).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'update', entityType: 'store', entityId: 's1' }),
      'session',
    );
  });

  it('updateMyStore no guarda nada si la tienda ya no está activa', async () => {
    guard.findActiveOwnStore.mockRejectedValue(
      Object.assign(new Error('suspendida'), { status: 403, code: 'STORE_SUSPENDED' }),
    );
    await expect(updateMyStore(req({ phone: '1' }), mockRes())).rejects.toMatchObject({
      code: 'STORE_SUSPENDED',
    });
    expect(record).not.toHaveBeenCalled();
  });
});

describe('myStoreBooksController', () => {
  it('busca la oferta siempre en la tienda de la sesión', async () => {
    StoreBook.findOne.mockReturnValue(chain(null));
    await expect(removeMyBook(req(), mockRes())).rejects.toMatchObject({ status: 404 });
    expect(StoreBook.findOne).toHaveBeenCalledWith({ store_id: 's1', book_id: 'b1' });
  });

  it('impide bajar el stock por debajo de lo reservado', async () => {
    StoreBook.findOne.mockReturnValue(chain({ reserved_count: 2 }));
    await expect(updateMyBook(req({ stock: 1 }), mockRes())).rejects.toMatchObject({
      code: 'STOCK_BELOW_RESERVED',
    });
    expect(StoreBook.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('responde 409 si una reserva gana la carrera de la actualización condicional', async () => {
    StoreBook.findOne.mockReturnValue(
      chain({ _id: 'sb1', reserved_count: 0, toObject: () => ({}) }),
    );
    StoreBook.findOneAndUpdate.mockResolvedValue(null);
    await expect(updateMyBook(req({ stock: 1 }), mockRes())).rejects.toMatchObject({
      code: 'STOCK_BELOW_RESERVED',
    });
    expect(record).not.toHaveBeenCalled();
  });

  it('impide retirar con reservas activas', async () => {
    StoreBook.findOne.mockReturnValue(chain({ reserved_count: 1 }));
    await expect(removeMyBook(req(), mockRes())).rejects.toMatchObject({
      code: 'HAS_ACTIVE_RESERVATIONS',
    });
  });

  it('impide retirar también con reservas pendientes (FR-022)', async () => {
    const offer = { _id: 'sb1', book_id: 'b1', reserved_count: 0, deleteOne: vi.fn() };
    StoreBook.findOne.mockReturnValue(chain(offer));
    Reservation.countDocuments.mockReturnValueOnce(chain(2));
    await expect(removeMyBook(req(), mockRes())).rejects.toMatchObject({
      code: 'HAS_ACTIVE_RESERVATIONS',
      message: 'No se puede retirar: hay 2 reservas activas',
    });
    expect(Reservation.countDocuments).toHaveBeenCalledWith({
      store_id: 's1',
      book_id: 'b1',
      is_active: true,
    });
    expect(offer.deleteOne).not.toHaveBeenCalled();
  });

  it('cada escritura bloquea la tienda activa en su transacción y se detiene si no lo está (B1)', async () => {
    guard.lockActiveOwnStore.mockRejectedValueOnce(
      Object.assign(new Error('suspendida'), { status: 403, code: 'STORE_SUSPENDED' }),
    );
    await expect(updateMyBook(req({ stock: 1 }), mockRes())).rejects.toMatchObject({
      code: 'STORE_SUSPENDED',
    });
    expect(guard.lockActiveOwnStore).toHaveBeenCalledWith('s1', 'u1', 'session');
    expect(StoreBook.findOne).not.toHaveBeenCalled();
  });

  it('retira, recalcula los resúmenes y audita cuando no hay reservas', async () => {
    const offer = { _id: 'sb1', book_id: 'b1', reserved_count: 0, deleteOne: vi.fn() };
    StoreBook.findOne.mockReturnValue(chain(offer));
    const res = mockRes();
    await removeMyBook(req(), res);
    expect(offer.deleteOne).toHaveBeenCalledWith({ session: 'session' });
    expect(refreshBookOffers).toHaveBeenCalledWith('b1', 'session');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'delete',
        entityType: 'store_book',
        userId: 'u1',
        // H8: el título del libro, no su id
        entityLabel: expect.stringMatching(/^Aura @ /),
      }),
      'session',
    );
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
