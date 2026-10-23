// adminStoresController con modelos y servicios mockeados (principio VI; T042 e incluye T068 de V1)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Store.js', () => ({ Store: { exists: vi.fn() } }));
vi.mock('../../../src/models/StoreBook.js', () => ({
  StoreBook: { countDocuments: vi.fn(), aggregate: vi.fn() },
}));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/cascadeService.js', () => ({ deleteStoreCascade: vi.fn() }));
vi.mock('../../../src/services/storeLifecycleService.js', () => ({ assignOwner: vi.fn() }));

const { Store } = await import('../../../src/models/Store.js');
const { StoreBook } = await import('../../../src/models/StoreBook.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const { deleteStoreCascade } = await import('../../../src/services/cascadeService.js');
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
    const res = mockRes();
    await controller.getStoreDeletionImpact({ validated: { params: { id: ID } } }, res);
    expect(res.json).toHaveBeenCalledWith({ books: 2, active_reservations: 0 });

    await controller.deleteStore(
      { user: { _id: 'admin' }, validated: { params: { id: ID } } },
      res,
    );
    expect(deleteStoreCascade).toHaveBeenCalledWith(ID, 'admin', 'session');
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
