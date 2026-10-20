// Catálogo público: listado con búsqueda y filtros, y detalle con disponibilidad (historia 1)
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Genre } from '../models/Genre.js';
import { Store } from '../models/Store.js';
import { StoreBook } from '../models/StoreBook.js';
import { containsRegExp } from '../utils/escapeRegExp.js';
import { notFound } from '../utils/httpError.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { emptyPage, paginate } from '../utils/pagination.js';
import {
  BOOK_POPULATE,
  toBookDetail,
  toBookSummary,
  toStoreAvailability,
} from '../utils/serializers.js';

/** Construye el filtro del catálogo. Devuelve null si el género indicado no existe. */
export async function buildCatalogFilter({ q, genre, author_id }) {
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
  return filter;
}

export async function listBooks(req, res) {
  const { page, limit, ...criteria } = req.validated.query;
  const filter = await buildCatalogFilter(criteria);
  if (!filter) return res.json(emptyPage({ page, limit }));
  const result = await paginate(Book, filter, {
    sort: { title_search: 1 },
    populate: BOOK_POPULATE,
    page,
    limit,
  });
  res.json({ ...result, items: result.items.map(toBookSummary) });
}

/** Carga el BookDetail del contrato: datos del libro y tiendas donde está disponible. */
export async function loadBookDetail(bookId) {
  const book = await Book.findById(bookId).populate(BOOK_POPULATE).lean();
  if (!book) throw notFound('Libro no encontrado');

  const storeBooks = await StoreBook.find({ book_id: book._id }).lean();
  const stores = storeBooks.length
    ? await Store.find({
        _id: mongoose.trusted({ $in: storeBooks.map((sb) => sb.store_id) }),
      }).lean()
    : [];
  const storesById = new Map(stores.map((store) => [String(store._id), store]));

  const availability = storeBooks
    .filter((storeBook) => storesById.has(String(storeBook.store_id)))
    .map((storeBook) =>
      toStoreAvailability(storesById.get(String(storeBook.store_id)), storeBook, book),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  return toBookDetail(book, availability);
}

export async function getBook(req, res) {
  res.json(await loadBookDetail(req.validated.params.id));
}
