// booksController con los modelos mockeados (principio VI; T024 y T040 de V1)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Book.js', () => ({ Book: { findById: vi.fn() } }));
vi.mock('../../../src/models/Genre.js', () => ({ Genre: { findOne: vi.fn() } }));
vi.mock('../../../src/models/Store.js', () => ({ Store: { find: vi.fn() } }));
vi.mock('../../../src/models/StoreBook.js', () => ({
  StoreBook: { find: vi.fn() },
  listedOfferFilter: () => ({ is_listed: { $ne: false } }),
  availableOf: (sb) => sb.stock - sb.reserved_count,
  effectivePriceOf: (sb) => sb.store_price_cents,
}));

const { Book } = await import('../../../src/models/Book.js');
const { Genre } = await import('../../../src/models/Genre.js');
const { Store } = await import('../../../src/models/Store.js');
const { StoreBook } = await import('../../../src/models/StoreBook.js');
const { buildCatalogFilter, loadBookDetail } =
  await import('../../../src/controllers/booksController.js');

const lean = (value) => ({ lean: async () => value, populate: () => lean(value) });

beforeEach(() => vi.clearAllMocks());

describe('buildCatalogFilter', () => {
  it('añade los filtros de disponibilidad y precio de V2', async () => {
    const filter = await buildCatalogFilter({ available: 'true', min_price: 100, max_price: 900 });
    expect(filter.available_offers).toMatchObject({ $gt: 0 });
    expect(filter.offer_prices).toMatchObject({ $elemMatch: { $gte: 100, $lte: 900 } });
  });

  it('un rango con un solo extremo solo usa ese límite', async () => {
    const filter = await buildCatalogFilter({ max_price: 500 });
    expect(filter.offer_prices.$elemMatch).toEqual({ $lte: 500 });
    expect(filter).not.toHaveProperty('available_offers');
  });

  it('devuelve null si la categoría no existe', async () => {
    Genre.findOne.mockReturnValue(lean(null));
    expect(await buildCatalogFilter({ genre: 'nada' })).toBeNull();
  });
});

describe('loadBookDetail', () => {
  it('responde 404 si el libro no existe', async () => {
    Book.findById.mockReturnValue(lean(null));
    await expect(loadBookDetail('b1')).rejects.toMatchObject({ status: 404 });
  });

  it('solo incluye ofertas de tiendas activas, ordenadas por nombre', async () => {
    Book.findById.mockReturnValue(lean({ _id: 'b1', title: 'Libro', author_ids: [] }));
    StoreBook.find.mockReturnValue(
      lean([
        { store_id: 's1', stock: 2, reserved_count: 0, store_price_cents: 500 },
        { store_id: 's2', stock: 1, reserved_count: 1, store_price_cents: 400 },
        { store_id: 's3', stock: 9, reserved_count: 0, store_price_cents: 100 },
      ]),
    );
    // Store.find ya filtra status: 'active'; s3 (suspendida) no llega
    Store.find.mockReturnValue(
      lean([
        { _id: 's2', name: 'Zeta', status: 'active' },
        { _id: 's1', name: 'Alfa', status: 'active' },
      ]),
    );
    const detail = await loadBookDetail('b1');
    expect(Store.find.mock.calls[0][0].status).toBe('active');
    expect(detail.offers.map((offer) => [offer.store_name, offer.can_reserve])).toEqual([
      ['Alfa', true],
      ['Zeta', false],
    ]);
  });
});
