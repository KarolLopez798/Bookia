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
  const availableOffers = book.available_offers ?? 0;
  return {
    id: String(book._id),
    title: book.title,
    authors: (book.author_ids ?? []).map(toNamedRef).filter(Boolean),
    isbn: book.isbn ?? null,
    genre,
    cover_url: book.cover_url ?? null,
    // Precio de referencia (opcional, FR-018): no es precio de venta
    price_cents: book.price_cents ?? null,
    min_price_cents: book.min_price_cents ?? null,
    available_offers: availableOffers,
    is_available: availableOffers > 0,
    rating_avg: book.rating_avg ?? null,
    rating_users: book.rating_users ?? 0,
    favorites_count: book.favorites_count ?? 0,
  };
}

export function toBookDetail(book, offers = []) {
  return {
    ...toBookSummary(book),
    description: book.description ?? null,
    publisher: toNamedRef(book.publisher_id),
    publication_year: book.publication_year ?? null,
    reviews_count: book.reviews_count ?? 0,
    offers,
  };
}

/** Oferta de una librería activa en la ficha del libro (contrato `Offer`). */
export function toOffer(store, storeBook) {
  const available = availableOf(storeBook);
  return {
    store_id: String(store._id),
    store_name: store.name,
    address: store.address,
    opening_hours: store.opening_hours,
    phone: store.phone ?? null,
    price_cents: storeBook.store_price_cents,
    available,
    is_sold_out: available <= 0,
    local_description: storeBook.local_description ?? null,
    edition_notes: storeBook.edition_notes ?? null,
    item_condition: storeBook.item_condition ?? 'new',
    can_reserve: available > 0 && store.status !== 'suspended',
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
    isbn: book.isbn ?? null,
    stock: storeBook.stock,
    reserved_count: storeBook.reserved_count,
    available: availableOf(storeBook),
    store_price_cents: storeBook.store_price_cents ?? null,
    effective_price_cents: effectivePriceOf(storeBook, book),
  };
}

export const toNamedEntity = (doc) => ({ id: String(doc._id), name: doc.name });
