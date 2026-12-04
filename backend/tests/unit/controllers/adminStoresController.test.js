// adminStoresController con modelos y servicios mockeados (principio VI; T042 e incluye T068 de V1)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Store.js', () => ({ Store: { exists: vi.fn(), findById: vi.fn() } }));
vi.mock('../../../src/models/StoreBook.js', () => ({
  StoreBook: { countDocuments: vi.fn(), aggregate: vi.fn() },
}));
vi.mock('../../../src/models/Reservation.js', () => ({
  Reservation: { countDocuments: vi.fn() },
}));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/cascadeService.js', () => ({ deleteStoreCascade: vi.fn() }));
vi.mock('../../../src/services/storeLifecycleService.js', () => ({
  assignOwner: vi.fn(),
  suspendStore: vi.fn(),
  activateStore: vi.fn(),
}));
vi.mock('../../../src/services/userAdminService.js', () => ({
  assertStoreOwnerEnabled: vi.fn(),
}));

const { Store } = await import('../../../src/models/Store.js');
const { StoreBook } = await import('../../../src/models/StoreBook.js');
const { Reservation } = await import('../../../src/models/Reservation.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const { deleteStoreCascade } = await import('../../../src/services/cascadeService.js');
const lifecycle = await import('../../../src/services/storeLifecycleService.js');
const controller = await import('../../../src/controllers/adminStoresController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
const ID = '64b000000000000000000001';

beforeEach(() => vi.clearAllMocks());

describe('listStores', () => {
  it('traduce owner=none y status a un filtro y cuenta los libros de la página', async () => {
    paginate.mockResolvedValue({
      items: [{ _id: ID, name: 'A', status: 'active', owner_user_id: null }],
      page: 1,
      limit: 20,
      total: 1,
      total_pages: 1,
    });
    StoreBook.aggregate.mockResolvedValue([{ _id: ID, books: 3 }]);
    const res = mockRes();
    await controller.listStores(
      { validated: { query: { status: 'active', owner: 'none', page: 1, limit: 20 } } },
      res,
    );
    expect(paginate.mock.calls[0][1]).toEqual({ status: 'active', owner_user_id: null });
    expect(res.json.mock.calls[0][0].items[0]).toMatchObject({ name: 'A', owner: null, books: 3 });
  });
});

describe('getStoreDeletionImpact y deleteStore', () => {
  it('responde 404 si la tienda no existe', async () => {
    Store.exists.mockResolvedValue(null);
    await expect(
      controller.getStoreDeletionImpact({ validated: { params: { id: ID } } }, mockRes()),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('informa del impacto y borra con la cascada en una transacción', async () => {
    Store.exists.mockResolvedValue({ _id: ID });
    StoreBook.countDocuments.mockResolvedValue(2);
    Reservation.countDocuments.mockResolvedValueOnce(3).mockResolvedValueOnce(1);
    const res = mockRes();
    await controller.getStoreDeletionImpact({ validated: { params: { id: ID } } }, res);
    expect(Reservation.countDocuments.mock.calls).toEqual([
      [{ store_id: ID, is_active: true }],
      [{ store_id: ID, status: 'pending' }],
    ]);
    expect(res.json).toHaveBeenCalledWith({
      books: 2,
      active_reservations: 3,
      pending_reservations: 1,
    });

    await controller.deleteStore(
      { user: { _id: 'admin' }, validated: { params: { id: ID } } },
      res,
    );
    expect(deleteStoreCascade).toHaveBeenCalledWith(ID, 'admin', 'session');
    expect(res.status).toHaveBeenCalledWith(204);
  });
});

describe('suspendStore y activateStore (FR-036)', () => {
  const adminStore = (status) => ({
    _id: ID,
    name: 'La Esquina',
    status,
    suspension_reason: status === 'suspended' ? 'Revisión' : null,
    pickup_window_days: 3,
    owner_user_id: null,
  });
  const findChain = (value) => ({ populate: () => ({ lean: async () => value }) });

  it('delegan en el servicio con el motivo y el administrador, y responden la tienda', async () => {
    StoreBook.aggregate.mockResolvedValue([]);
    Store.findById.mockReturnValueOnce(findChain(adminStore('suspended')));
    const res = mockRes();
    await controller.suspendStore(
      { user: { _id: 'admin' }, validated: { params: { id: ID }, body: { reason: 'Revisión' } } },
      res,
    );
    expect(lifecycle.suspendStore).toHaveBeenCalledWith(ID, 'Revisión', 'admin', 'session');
    expect(res.json.mock.calls[0][0]).toMatchObject({
      status: 'suspended',
      suspension_reason: 'Revisión',
      books: 0,
    });

    Store.findById.mockReturnValueOnce(findChain(adminStore('active')));
    await controller.activateStore(
      { user: { _id: 'admin' }, validated: { params: { id: ID } } },
      res,
    );
    expect(lifecycle.activateStore).toHaveBeenCalledWith(ID, 'admin', 'session');
    expect(res.json.mock.calls[1][0]).toMatchObject({ status: 'active', suspension_reason: null });
  });

  it('propagan los conflictos del servicio sin consultar la tienda', async () => {
    lifecycle.suspendStore.mockRejectedValueOnce(
      Object.assign(new Error('Ya suspendida'), { status: 409 }),
    );
    await expect(
      controller.suspendStore(
        { user: { _id: 'admin' }, validated: { params: { id: ID }, body: { reason: 'X' } } },
        mockRes(),
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(Store.findById).not.toHaveBeenCalled();
  });
});
