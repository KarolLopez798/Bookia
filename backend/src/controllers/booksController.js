// Catálogo público: listado con búsqueda y filtros, y ficha con las ofertas de cada librería (US2)
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Genre } from '../models/Genre.js';
import { Store } from '../models/Store.js';
import { StoreBook, listedOfferFilter } from '../models/StoreBook.js';
import { markFavorites } from '../services/favoriteService.js';
import { containsRegExp } from '../utils/escapeRegExp.js';
import { notFound } from '../utils/httpError.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { emptyPage, paginate } from '../utils/pagination.js';
import { BOOK_POPULATE, toBookDetail, toBookSummary, toOffer } from '../utils/serializers.js';

const SORTS = {
  title: { title_search: 1, _id: 1 },
  // Novedades: libros añadidos más recientemente (FR-009)
  newest: { created_at: -1, _id: -1 },
};

/** Construye el filtro del catálogo. Devuelve null si el género indicado no existe. */
export async function buildCatalogFilter({ q, genre, author_id, available, min_price, max_price }) {
  const filter = {};
  if (genre) {
    const found = await Genre.findOne({ slug: genre }, { _id: 1 }).lean();
    if (!found) return null;
    filter.genre_id = found._id;
  }
  if (author_id) filter.author_ids = author_id;
  const term = normalizeSearch(q);
  if (term) {
    // Búsqueda parcial literal en el título o en cualquiera de los autores (FR-010)
    const pattern = containsRegExp(term);
    filter.$or = [{ title_search: pattern }, { author_search: pattern }];
  }
  if (available === 'true') filter.available_offers = mongoose.trusted({ $gt: 0 });
  if (min_price !== undefined || max_price !== undefined) {
    // Al menos una oferta de una librería activa dentro del rango (research V2-R6)
    const range = {};
    if (min_price !== undefined) range.$gte = min_price;
    if (max_price !== undefined) range.$lte = max_price;
    filter.offer_prices = mongoose.trusted({ $elemMatch: range });
  }
  return filter;
}

export async function listBooks(req, res) {
  const { page, limit, sort, ...criteria } = req.validated.query;
  const filter = await buildCatalogFilter(criteria);
  if (!filter) return res.json(emptyPage({ page, limit }));
  const result = await paginate(Book, filter, {
    sort: SORTS[sort] ?? SORTS.title,
    populate: BOOK_POPULATE,
    page,
    limit,
  });
  // is_favorite solo con sesión de lector, con una sola consulta para la página (T079)
  res.json({ ...result, items: await markFavorites(req.user, result.items.map(toBookSummary)) });
}

/**
 * Carga el BookDetail del contrato: datos del libro y ofertas publicadas de las librerías activas
 * (una oferta nueva que espera la revisión de su precio no se muestra, T111).
 */
export async function loadBookDetail(bookId) {
  const book = await Book.findById(bookId).populate(BOOK_POPULATE).lean();
  if (!book) throw notFound('Libro no encontrado');

  const storeBooks = await StoreBook.find({ book_id: book._id, ...listedOfferFilter() }).lean();
  const stores = storeBooks.length
    ? await Store.find({
        _id: mongoose.trusted({ $in: storeBooks.map((sb) => sb.store_id) }),
        status: 'active',
      }).lean()
    : [];
  const storesById = new Map(stores.map((store) => [String(store._id), store]));

  const offers = storeBooks
    .filter((storeBook) => storesById.has(String(storeBook.store_id)))
    .map((storeBook) => toOffer(storesById.get(String(storeBook.store_id)), storeBook))
    .sort((a, b) => a.store_name.localeCompare(b.store_name, 'es'));

  return toBookDetail(book, offers);
}

export async function getBook(req, res) {
  const [detail] = await markFavorites(req.user, [await loadBookDetail(req.validated.params.id)]);
  res.json(detail);
}
