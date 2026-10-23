// Controladores con los modelos y servicios mockeados (principio VI). Los casos de
// storeBooksController de V1 pasaron a unit/controllers/myStoreControllers.test.js (T105)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/models/Genre.js', () => ({
  Genre: { findOne: vi.fn(), find: vi.fn() },
}));

const { Genre } = await import('../../src/models/Genre.js');
const { buildCatalogFilter } = await import('../../src/controllers/booksController.js');
const { getConfig, listGenres } = await import('../../src/controllers/configController.js');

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
