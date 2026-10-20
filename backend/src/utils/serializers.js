// Formas de respuesta del contrato a partir de documentos planos (lean) y poblados
import { availableOf, effectivePriceOf } from '../models/StoreBook.js';

/** Referencias que se pueblan al leer libros. */
export const BOOK_POPULATE = [
  { path: 'author_ids', select: 'name' },
  { path: 'genre_id', select: 'name slug' },
  { path: 'publisher_id', select: 'name' },
];

const toNamedRef = (doc) => (doc?._id ? { id: String(doc._id), name: doc.name } : null);

export function toBookSummary(book) {
  const genre = book.genre_id?._id
    ? { id: String(book.genre_id._id), name: book.genre_id.name, slug: book.genre_id.slug }
    : null;
  return {
    id: String(book._id),
    title: book.title,
    authors: (book.author_ids ?? []).map(toNamedRef).filter(Boolean),
    isbn: book.isbn,
    genre,
    price_cents: book.price_cents,
  };
}

export function toBookDetail(book, stores = []) {
  return {
    ...toBookSummary(book),
    description: book.description ?? null,
    publisher: toNamedRef(book.publisher_id),
    publication_year: book.publication_year ?? null,
    stores,
  };
}

export function toStoreAvailability(store, storeBook, book) {
  const available = availableOf(storeBook);
  return {
    store_id: String(store._id),
    name: store.name,
    address: store.address,
    opening_hours: store.opening_hours,
    phone: store.phone ?? null,
    price_cents: effectivePriceOf(storeBook, book),
    available,
    is_sold_out: available <= 0,
  };
}

export function toStoreJson(store) {
  return {
    id: String(store._id),
    name: store.name,
    address: store.address,
    opening_hours: store.opening_hours,
    phone: store.phone ?? null,
  };
}

export function toStoreBookItem(storeBook, book) {
  return {
    book_id: String(book._id),
    title: book.title,
    authors: (book.author_ids ?? []).map(toNamedRef).filter(Boolean),
    isbn: book.isbn,
    stock: storeBook.stock,
    reserved_count: storeBook.reserved_count,
    available: availableOf(storeBook),
    store_price_cents: storeBook.store_price_cents ?? null,
    effective_price_cents: effectivePriceOf(storeBook, book),
  };
}

export const toNamedEntity = (doc) => ({ id: String(doc._id), name: doc.name });
