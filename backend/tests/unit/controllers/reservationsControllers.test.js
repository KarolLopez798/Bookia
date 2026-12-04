// reservationsController (lector) y myStoreReservationsController (librería) con el servicio de
// reservas y la paginación mockeados (principio VI; T061)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/services/reservationService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  createReservation: vi.fn(),
  expireAllOverdue: vi.fn(),
  runTransition: vi.fn(),
}));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));

const { Reservation } = await import('../../../src/models/Reservation.js');
const service = await import('../../../src/services/reservationService.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const reader = await import('../../../src/controllers/reservationsController.js');
const store = await import('../../../src/controllers/myStoreReservationsController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};
const reservation = (overrides = {}) => ({
  _id: 'r1',
  book_id: 'b1',
  book_title: 'Aura',
  store_id: 's1',
  store_name: 'La Esquina',
  store_address: 'Centro',
  price_cents: 15000,
  status: 'pending',
  created_at: new Date('2026-10-22'),
  expires_at: new Date('2026-10-29'),
  ...overrides,
});
const page = (items) => ({ items, page: 1, limit: 20, total: items.length, total_pages: 1 });

beforeEach(() => vi.clearAllMocks());

describe('reservationsController (lector)', () => {
  it('reserve crea la reserva a nombre de la sesión, en una transacción, y responde 201', async () => {
    service.createReservation.mockResolvedValue(reservation());
    const res = mockRes();
    await reader.reserve(
      { user: { _id: 'u1' }, validated: { body: { book_id: 'b1', store_id: 's1' } } },
      res,
    );
    expect(service.createReservation).toHaveBeenCalledWith(
      { userId: 'u1', bookId: 'b1', storeId: 's1' },
      'session',
    );
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0]).toEqual({
      id: 'r1',
      book: { id: 'b1', title: 'Aura' },
      store: { id: 's1', name: 'La Esquina', address: 'Centro' },
      price_cents: 15000,
      status: 'pending',
      created_at: new Date('2026-10-22'),
      accepted_at: null,
      pickup_deadline: null,
      expires_at: new Date('2026-10-29'),
      closed_at: null,
      close_reason: null,
      close_note: null,
    });
  });

  it('listMyReservations vence antes de leer y filtra por el lector y el estado', async () => {
    paginate.mockResolvedValue(page([reservation()]));
    const res = mockRes();
    await reader.listMyReservations(
      { user: { _id: 'u1' }, validated: { query: { status: 'pending', page: 1, limit: 20 } } },
      res,
    );
    expect(service.expireAllOverdue).toHaveBeenCalledWith({ user_id: 'u1' });
    expect(paginate.mock.calls[0][1]).toEqual({ user_id: 'u1', status: 'pending' });
    expect(paginate.mock.calls[0][2].sort).toEqual({ created_at: -1, _id: -1 });
    expect(res.json.mock.calls[0][0].items[0]).not.toHaveProperty('reader');
  });

  it('cancelMyReservation solo actúa sobre las reservas del lector', async () => {
    service.runTransition.mockResolvedValue(reservation({ status: 'cancelled' }));
    const res = mockRes();
    await reader.cancelMyReservation(
      { user: { _id: 'u1' }, validated: { params: { id: 'r1' } } },
      res,
    );
    expect(service.runTransition).toHaveBeenCalledWith('r1', 'user_cancelled', {
      userId: 'u1',
      actorId: 'u1',
      actorKind: 'reader',
    });
    expect(res.json.mock.calls[0][0].status).toBe('cancelled');
  });
});

describe('myStoreReservationsController (librería)', () => {
  const req = (body) => ({
    user: { _id: 'owner' },
    store: { _id: 's1' },
    validated: { params: { id: 'r1' }, body },
  });
  const context = (requireActiveStore) => ({
    storeId: 's1',
    ownerId: 'owner',
    actorId: 'owner',
    actorKind: 'store',
    requireActiveStore,
  });

  it('lista las de su tienda con el nombre del lector, después de vencer las caducadas', async () => {
    paginate.mockResolvedValue(page([reservation()]));
    const populate = vi.spyOn(Reservation, 'populate').mockImplementation(async ([item]) => {
      item.user_id = { _id: 'u1', name: 'Ana' };
    });
    const res = mockRes();
    await store.listStoreReservations(
      { store: { _id: 's1' }, validated: { query: { page: 1, limit: 20 } } },
      res,
    );
    expect(service.expireAllOverdue).toHaveBeenCalledWith({ store_id: 's1' });
    expect(paginate.mock.calls[0][1]).toEqual({ store_id: 's1' });
    expect(res.json.mock.calls[0][0].items[0].reader).toEqual({ name: 'Ana' });
    // Solo el nombre: la librería no ve el correo
    expect(populate.mock.calls[0][1]).toEqual({ path: 'user_id', select: 'name' });
  });

  it('cada acción usa la tienda de la sesión; la recogida no exige tienda activa', async () => {
    service.runTransition.mockResolvedValue(reservation({ status: 'accepted' }));
    await store.acceptReservation(req(), mockRes());
    await store.rejectReservation(req({ note: 'Sin ejemplares' }), mockRes());
    await store.rejectReservation(req({}), mockRes());
    await store.cancelReservation(req({ note: 'Se perdió' }), mockRes());
    await store.pickupReservation(req(), mockRes());
    expect(service.runTransition.mock.calls).toEqual([
      ['r1', 'accept', { ...context(true), note: undefined }],
      ['r1', 'store_rejected', { ...context(true), note: 'Sin ejemplares' }],
      ['r1', 'store_rejected', { ...context(true), note: undefined }],
      ['r1', 'store_cancelled', { ...context(true), note: 'Se perdió' }],
      ['r1', 'picked_up', { ...context(false), note: undefined }],
    ]);
  });

  it('propaga los errores del servicio (por ejemplo, OUT_OF_STOCK)', async () => {
    service.runTransition.mockRejectedValue(Object.assign(new Error('x'), { status: 409 }));
    await expect(store.acceptReservation(req(), mockRes())).rejects.toMatchObject({
      status: 409,
    });
  });
});
