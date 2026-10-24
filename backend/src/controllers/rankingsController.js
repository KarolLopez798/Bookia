// Rankings públicos (US5 y US6): Populares por favoritos (FR-040, research V2-R11) y Mejor
// calificados por promedio con un mínimo de lectores distintos (FR-046, research V2-R12). Leen los
// resúmenes de Book que mantienen favoriteService y ratingService en sus transacciones
import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { Book } from '../models/Book.js';
import { markFavorites } from '../services/favoriteService.js';
import { paginate } from '../utils/pagination.js';
import { BOOK_POPULATE, toBookSummary } from '../utils/serializers.js';

// _id al final: el orden es estable entre páginas aunque coincidan todos los demás campos
const POPULAR_SORT = { favorites_count: -1, title_search: 1, _id: 1 };
const TOP_RATED_SORT = { rating_avg: -1, rating_users: -1, title_search: 1, _id: 1 };

async function sendRanking(req, res, filter, sort) {
  const { page, limit } = req.validated.query;
  const result = await paginate(Book, filter, { sort, populate: BOOK_POPULATE, page, limit });
  res.json({ ...result, items: await markFavorites(req.user, result.items.map(toBookSummary)) });
}

/** GET /rankings/popular: libros con al menos un favorito; empate alfabético por título. */
export const popular = (req, res) =>
  sendRanking(req, res, { favorites_count: mongoose.trusted({ $gt: 0 }) }, POPULAR_SORT);

/** GET /rankings/topRated: libros con reseñas vigentes de al menos MIN_TOP_RATED_USERS lectores. */
export const topRated = (req, res) =>
  sendRanking(
    req,
    res,
    { rating_users: mongoose.trusted({ $gte: ENV.MIN_TOP_RATED_USERS }) },
    TOP_RATED_SORT,
  );
