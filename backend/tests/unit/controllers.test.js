// Controladores con los modelos y servicios mockeados (principio VI)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/models/Genre.js', () => ({
  Genre: { findOne: vi.fn(), find: vi.fn() },
}));
vi.mock('../../src/models/StoreBook.js', () => ({
  StoreBook: { findOne: vi.fn() },
  availableOf: (sb) => sb.stock - sb.reserved_count,
  effectivePriceOf: (sb, book) => sb.store_price_cents ?? book.price_cents,
}));
vi.mock('../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../src/services/auditService.js', () => ({ record: vi.fn() }));
vi.mock('../../src/services/offerStatsService.js', () => ({ refreshBookOffers: vi.fn() }));

const { Genre } = await import('../../src/models/Genre.js');
const { StoreBook } = await import('../../src/models/StoreBook.js');
const { record } = await import('../../src/services/auditService.js');
const { buildCatalogFilter } = await import('../../src/controllers/booksController.js');
const { getConfig, listGenres } = await import('../../src/controllers/configController.js');
const { updateStoreBook, removeStoreBook } =
  await import('../../src/controllers/storeBooksController.js');

const chain = (value) => ({
  sort: () => chain(value),
  session: () => chain(value),
  lean: async () => value,
  then: (resolve) => resolve(value),
});

beforeEach(() => vi.clearAllMocks());

describe('booksController.buildCatalogFilter', () => {
  it('combina género, autor y término escapado', async () => {
    Genre.findOne.mockReturnValue(chain({ _id: 'g1' }));
    const filter = await buildCatalogFilter({ q: 'Cien Años.*', genre: 'novela', author_id: 'a1' });
    expect(filter.genre_id).toBe('g1');
    expect(filter.author_ids).toBe('a1');
    expect(filter.$or[0].title_search.source).toBe('cien anos\\.\\*');
    expect(filter.$or[1].author_search.source).toBe('cien anos\\.\\*');
  });

  it('devuelve null si el género no existe', async () => {
    Genre.findOne.mockReturnValue(chain(null));
    expect(await buildCatalogFilter({ genre: 'nada' })).toBeNull();
  });
});

describe('configController', () => {
  it('getConfig expone la moneda y listGenres serializa los géneros', async () => {
    const res = { json: vi.fn() };
    getConfig({}, res);
    expect(res.json.mock.calls[0][0].currency).toBe('MXN');
    Genre.find.mockReturnValue(chain([{ _id: 'g1', name: 'Novela', slug: 'novela' }]));
    await listGenres({}, res);
    expect(res.json.mock.calls[1][0]).toEqual([{ id: 'g1', name: 'Novela', slug: 'novela' }]);
  });
});

describe('storeBooksController', () => {
  const req = (body = {}) => ({
    validated: { params: { id: 's1', bookId: 'b1' }, body },
    user: { _id: 'u1' },
  });

  it('impide bajar el stock por debajo de lo reservado', async () => {
    StoreBook.findOne.mockReturnValue(chain({ reserved_count: 2 }));
    await expect(updateStoreBook(req({ stock: 1 }), {})).rejects.toMatchObject({
      code: 'STOCK_BELOW_RESERVED',
    });
    expect(record).not.toHaveBeenCalled();
  });

  it('impide desasociar con reservas activas y responde 404 sin asociación', async () => {
    StoreBook.findOne.mockReturnValue(chain({ reserved_count: 1 }));
    await expect(removeStoreBook(req(), {})).rejects.toMatchObject({
      code: 'HAS_ACTIVE_RESERVATIONS',
    });
    StoreBook.findOne.mockReturnValue(chain(null));
    await expect(removeStoreBook(req(), {})).rejects.toMatchObject({ status: 404 });
  });

  it('desasocia y audita cuando no hay reservas', async () => {
    const storeBook = { _id: 'sb1', book_id: 'b1', reserved_count: 0, deleteOne: vi.fn() };
    StoreBook.findOne.mockReturnValue(chain(storeBook));
    const res = { status: vi.fn(() => res), end: vi.fn() };
    await removeStoreBook(req(), res);
    expect(storeBook.deleteOne).toHaveBeenCalledWith({ session: 'session' });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'delete', entityType: 'store_book', userId: 'u1' }),
      'session',
    );
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
