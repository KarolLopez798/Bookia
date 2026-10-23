// Favoritos del lector de la sesión (FR-039, US5): su lista con la disponibilidad actual y las
// altas y bajas idempotentes, siempre sobre su propia cuenta (no hay ningún id de usuario)
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Favorite } from '../models/Favorite.js';
import { addFavorite, removeFavorite } from '../services/favoriteService.js';
import { runInTransaction } from '../services/transaction.js';
import { paginate } from '../utils/pagination.js';
import { BOOK_POPULATE, toBookSummary } from '../utils/serializers.js';

/** GET /favorites: página de BookSummary, del favorito más reciente al más antiguo. */
export async function listFavorites(req, res) {
  const { page, limit } = req.validated.query;
  const result = await paginate(
    Favorite,
    { user_id: req.user._id },
    { sort: { created_at: -1, _id: -1 }, page, limit },
  );
  const books = await Book.find({
    _id: mongoose.trusted({ $in: result.items.map((favorite) => favorite.book_id) }),
  })
    .populate(BOOK_POPULATE)
    .lean();
  const booksById = new Map(books.map((book) => [String(book._id), book]));
  const items = result.items
    .map((favorite) => booksById.get(String(favorite.book_id)))
    .filter(Boolean)
    .map((book) => ({ ...toBookSummary(book), is_favorite: true }));
  res.json({ ...result, items });
}

/** PUT /favorites/:bookId: 204 aunque ya fuera favorito; 404 si el libro no existe. */
export async function putFavorite(req, res) {
  const { bookId } = req.validated.params;
  await runInTransaction((session) => addFavorite(req.user._id, bookId, session));
  res.status(204).end();
}

/** DELETE /favorites/:bookId: 204 aunque no fuera favorito. */
export async function deleteFavorite(req, res) {
  const { bookId } = req.validated.params;
  await runInTransaction((session) => removeFavorite(req.user._id, bookId, session));
  res.status(204).end();
}
