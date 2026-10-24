// Sección Reseñas del panel (FR-051, US8 escenario 4): por libro, el promedio, los lectores
// contados y el total de reseñas visibles. Los comentarios se piden con GET /books/:id/reviews
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { containsRegExp } from '../utils/escapeRegExp.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { paginate } from '../utils/pagination.js';
import { BOOK_POPULATE, toBookSummary } from '../utils/serializers.js';

export const REVIEW_STATS_SORTS = {
  reviews: { reviews_count: -1, title_search: 1, _id: 1 },
  rating: { rating_avg: -1, rating_users: -1, title_search: 1, _id: 1 },
  title: { title_search: 1, _id: 1 },
};

/** GET /admin/reviewStats: solo los libros con alguna reseña visible. */
export async function reviewStats(req, res) {
  const { q, sort, page, limit } = req.validated.query;
  const filter = { reviews_count: mongoose.trusted({ $gt: 0 }) };
  const term = normalizeSearch(q);
  if (term) {
    const pattern = containsRegExp(term);
    filter.$or = [{ title_search: pattern }, { author_search: pattern }];
  }
  const result = await paginate(Book, filter, {
    sort: REVIEW_STATS_SORTS[sort],
    populate: BOOK_POPULATE,
    page,
    limit,
  });
  res.json({
    ...result,
    items: result.items.map((book) => ({
      book: toBookSummary(book),
      rating_avg: book.rating_avg ?? null,
      rating_users: book.rating_users ?? 0,
      reviews_count: book.reviews_count ?? 0,
    })),
  });
}
