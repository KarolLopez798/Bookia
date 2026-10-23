// favoritesController con los modelos y servicios mockeados (principio VI; T077)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Book.js', () => ({ Book: { find: vi.fn() } }));
vi.mock('../../../src/models/Favorite.js', () => ({ Favorite: {} }));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));
vi.mock('../../../src/services/favoriteService.js', () => ({
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
}));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));

const { Book } = await import('../../../src/models/Book.js');
const { Favorite } = await import('../../../src/models/Favorite.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const { addFavorite, removeFavorite } = await import('../../../src/services/favoriteService.js');
const { deleteFavorite, listFavorites, putFavorite } =
  await import('../../../src/controllers/favoritesController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
const req = (validated) => ({ user: { _id: 'u1', role: 'user' }, validated });
const book = (id, title) => ({ _id: id, title, author_ids: [], available_offers: 1 });

beforeEach(() => vi.clearAllMocks());

describe('putFavorite y deleteFavorite', () => {
  it('actúan sobre la cuenta de la sesión dentro de una transacción y responden 204', async () => {
    const res = mockRes();
    await putFavorite(req({ params: { bookId: 'b1' } }), res);
    expect(addFavorite).toHaveBeenCalledWith('u1', 'b1', 'session');
    expect(res.status).toHaveBeenCalledWith(204);

    await deleteFavorite(req({ params: { bookId: 'b1' } }), res);
    expect(removeFavorite).toHaveBeenCalledWith('u1', 'b1', 'session');
    expect(res.status).toHaveBeenCalledTimes(2);
  });

  it('propaga el 404 de un libro inexistente', async () => {
    addFavorite.mockRejectedValue({ status: 404 });
    await expect(putFavorite(req({ params: { bookId: 'b9' } }), mockRes())).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('listFavorites', () => {
  it('devuelve BookSummary en el orden de los favoritos, con is_favorite', async () => {
    paginate.mockResolvedValue({
      items: [{ book_id: 'b2' }, { book_id: 'b1' }, { book_id: 'gone' }],
      page: 1,
      limit: 20,
      total: 3,
      total_pages: 1,
    });
    Book.find.mockReturnValue({
      populate: () => ({ lean: async () => [book('b1', 'Aura'), book('b2', 'Zorba')] }),
    });
    const res = mockRes();
    await listFavorites(req({ query: { page: 1, limit: 20 } }), res);

    const [model, filter, options] = paginate.mock.calls[0];
    expect(model).toBe(Favorite);
    expect(filter).toEqual({ user_id: 'u1' });
    expect(options.sort).toEqual({ created_at: -1, _id: -1 });
    const body = res.json.mock.calls[0][0];
    expect(body.items.map(({ title, is_favorite }) => [title, is_favorite])).toEqual([
      ['Zorba', true],
      ['Aura', true],
    ]);
    expect(body.total).toBe(3);
  });
});
