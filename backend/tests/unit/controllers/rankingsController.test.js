// rankingsController con la paginación y los favoritos mockeados (T090): filtros y orden de
// research V2-R11 y V2-R12
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));
vi.mock('../../../src/services/favoriteService.js', () => ({
  markFavorites: vi.fn(async (user, items) => items),
}));

const { paginate } = await import('../../../src/utils/pagination.js');
const { markFavorites } = await import('../../../src/services/favoriteService.js');
const { ENV } = await import('../../../src/config/env.js');
const { popular, topRated } = await import('../../../src/controllers/rankingsController.js');

const BOOK = { _id: 'b1', title: 'Aura', author_ids: [], favorites_count: 2 };
const request = (user = null) => ({ user, validated: { query: { page: 2, limit: 5 } } });
const response = () => ({ json: vi.fn() });

beforeEach(() => {
  vi.clearAllMocks();
  paginate.mockResolvedValue({ items: [BOOK], page: 2, limit: 5, total: 6, total_pages: 2 });
});

describe('rankingsController', () => {
  it('popular filtra los libros con favoritos y desempata por título', async () => {
    const res = response();
    await popular(request(), res);
    const [, filter, options] = paginate.mock.calls[0];
    expect(filter.favorites_count).toMatchObject({ $gt: 0 });
    expect(options).toMatchObject({
      sort: { favorites_count: -1, title_search: 1, _id: 1 },
      page: 2,
      limit: 5,
    });
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        total: 6,
        items: [expect.objectContaining({ id: 'b1', favorites_count: 2 })],
      }),
    );
  });

  it('topRated usa el mínimo de lectores de la configuración y el orden de FR-046', async () => {
    await topRated(request(), response());
    const [, filter, options] = paginate.mock.calls[0];
    expect(filter.rating_users).toMatchObject({ $gte: ENV.MIN_TOP_RATED_USERS });
    expect(options.sort).toEqual({ rating_avg: -1, rating_users: -1, title_search: 1, _id: 1 });
  });

  it('marca los favoritos del lector de la sesión', async () => {
    const reader = { _id: 'u1', role: 'user' };
    await popular(request(reader), response());
    expect(markFavorites).toHaveBeenCalledWith(reader, [expect.objectContaining({ id: 'b1' })]);
  });
});
