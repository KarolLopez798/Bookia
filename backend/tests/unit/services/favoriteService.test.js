// favoriteService con Favorite y Book mockeados (principio VI, research V2-R11; T077)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Book.js', () => ({ Book: { exists: vi.fn(), updateOne: vi.fn() } }));
vi.mock('../../../src/models/Favorite.js', () => ({
  Favorite: { updateOne: vi.fn(), deleteOne: vi.fn(), find: vi.fn() },
}));

const { Book } = await import('../../../src/models/Book.js');
const { Favorite } = await import('../../../src/models/Favorite.js');
const { addFavorite, markFavorites, removeFavorite } =
  await import('../../../src/services/favoriteService.js');

const existsResult = (value) => ({ session: vi.fn(async () => value) });

beforeEach(() => vi.clearAllMocks());

describe('addFavorite', () => {
  it('responde 404 si el libro no existe, sin crear nada', async () => {
    Book.exists.mockReturnValue(existsResult(null));
    await expect(addFavorite('u1', 'b1', 'session')).rejects.toMatchObject({ status: 404 });
    expect(Favorite.updateOne).not.toHaveBeenCalled();
  });

  it('crea el favorito con upsert y suma 1 al contador en la misma sesión', async () => {
    Book.exists.mockReturnValue(existsResult({ _id: 'b1' }));
    Favorite.updateOne.mockResolvedValue({ upsertedCount: 1 });
    expect(await addFavorite('u1', 'b1', 'session')).toBe(true);
    expect(Favorite.updateOne).toHaveBeenCalledWith(
      { user_id: 'u1', book_id: 'b1' },
      { $setOnInsert: { user_id: 'u1', book_id: 'b1' } },
      { upsert: true, session: 'session' },
    );
    expect(Book.updateOne).toHaveBeenCalledWith(
      { _id: 'b1' },
      { $inc: { favorites_count: 1 } },
      { session: 'session' },
    );
  });

  it('si ya era favorito no toca el contador', async () => {
    Book.exists.mockReturnValue(existsResult({ _id: 'b1' }));
    Favorite.updateOne.mockResolvedValue({ upsertedCount: 0 });
    expect(await addFavorite('u1', 'b1', 'session')).toBe(false);
    expect(Book.updateOne).not.toHaveBeenCalled();
  });
});

describe('removeFavorite', () => {
  it('resta 1, de forma condicional, solo si borró el favorito', async () => {
    Favorite.deleteOne.mockResolvedValue({ deletedCount: 1 });
    expect(await removeFavorite('u1', 'b1', 'session')).toBe(true);
    const [filter, update, options] = Book.updateOne.mock.calls[0];
    expect(filter._id).toBe('b1');
    expect(filter.favorites_count).toMatchObject({ $gt: 0 });
    expect(update).toEqual({ $inc: { favorites_count: -1 } });
    expect(options).toEqual({ session: 'session' });
  });

  it('desmarcar algo que no era favorito no hace nada', async () => {
    Favorite.deleteOne.mockResolvedValue({ deletedCount: 0 });
    expect(await removeFavorite('u1', 'b1', 'session')).toBe(false);
    expect(Book.updateOne).not.toHaveBeenCalled();
  });
});

describe('markFavorites', () => {
  const summaries = [{ id: 'b1' }, { id: 'b2' }];

  it('sin sesión de lector devuelve los libros tal cual y no consulta', async () => {
    expect(await markFavorites(null, summaries)).toBe(summaries);
    expect(await markFavorites({ _id: 'a1', role: 'admin' }, summaries)).toBe(summaries);
    expect(await markFavorites({ _id: 'u1', role: 'user' }, [])).toEqual([]);
    expect(Favorite.find).not.toHaveBeenCalled();
  });

  it('marca los favoritos del lector con una sola consulta', async () => {
    Favorite.find.mockReturnValue({ lean: async () => [{ book_id: 'b2' }] });
    const marked = await markFavorites({ _id: 'u1', role: 'user' }, summaries);
    expect(marked).toEqual([
      { id: 'b1', is_favorite: false },
      { id: 'b2', is_favorite: true },
    ]);
    expect(Favorite.find).toHaveBeenCalledTimes(1);
    const [filter] = Favorite.find.mock.calls[0];
    expect(filter.user_id).toBe('u1');
    expect(filter.book_id).toMatchObject({ $in: ['b1', 'b2'] });
  });
});
