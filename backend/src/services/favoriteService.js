// Favoritos del lector y el contador Book.favorites_count (FR-039, research V2-R11). Las altas y
// bajas se llaman dentro de una transacción: el contador solo cambia si el favorito se creó o se
// borró de verdad, así que repetir la operación no altera nada.
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Favorite } from '../models/Favorite.js';
import { notFound } from '../utils/httpError.js';

/** Marca un libro como favorito. Devuelve true si el favorito es nuevo; 404 si no hay libro. */
export async function addFavorite(userId, bookId, session) {
  if (!(await Book.exists({ _id: bookId }).session(session ?? null))) {
    throw notFound('Libro no encontrado');
  }
  const result = await Favorite.updateOne(
    { user_id: userId, book_id: bookId },
    { $setOnInsert: { user_id: userId, book_id: bookId } },
    { upsert: true, session },
  );
  const created = result.upsertedCount === 1;
  if (created) {
    await Book.updateOne({ _id: bookId }, { $inc: { favorites_count: 1 } }, { session });
  }
  return created;
}

/** Quita un favorito. Devuelve true si existía; desmarcar dos veces no hace nada. */
export async function removeFavorite(userId, bookId, session) {
  const result = await Favorite.deleteOne({ user_id: userId, book_id: bookId }, { session });
  const removed = result.deletedCount === 1;
  if (removed) {
    await Book.updateOne(
      { _id: bookId, favorites_count: mongoose.trusted({ $gt: 0 }) },
      { $inc: { favorites_count: -1 } },
      { session },
    );
  }
  return removed;
}

/**
 * Añade `is_favorite` a una lista de BookSummary, solo si la sesión es de un lector (contrato
 * § Catálogo). Hace una sola consulta para toda la página.
 */
export async function markFavorites(user, summaries) {
  if (user?.role !== 'user' || summaries.length === 0) return summaries;
  const favorites = await Favorite.find(
    { user_id: user._id, book_id: mongoose.trusted({ $in: summaries.map(({ id }) => id) }) },
    { book_id: 1 },
  ).lean();
  const favoriteIds = new Set(favorites.map((favorite) => String(favorite.book_id)));
  return summaries.map((summary) => ({ ...summary, is_favorite: favoriteIds.has(summary.id) }));
}
