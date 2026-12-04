// Formas de respuesta del contrato a partir de documentos planos (lean) y poblados
import { availableOf, effectivePriceOf } from '../models/StoreBook.js';

/** Referencias que se pueblan al leer libros. */
export const BOOK_POPULATE = [
  { path: 'author_ids', select: 'name' },
  { path: 'genre_id', select: 'name slug' },
  { path: 'publisher_id', select: 'name' },
];

const toNamedRef = (doc) => (doc?._id ? { id: String(doc._id), name: doc.name } : null);

/** Dirección de la portada: la subida (V3), que sirve la propia API, o la externa. */
const coverUrlOf = (book) =>
  book.cover_file_id ? `/api/covers/${book.cover_file_id}` : (book.cover_url ?? null);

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
    cover_url: coverUrlOf(book),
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

/** MyStore del contrato: datos de la librería tal como los ve su propietario. */
export function toMyStore(store) {
  return {
    id: String(store._id),
    name: store.name,
    address: store.address,
    opening_hours: store.opening_hours,
    phone: store.phone ?? null,
    status: store.status,
    suspension_reason: store.suspension_reason ?? null,
    pickup_window_days: store.pickup_window_days,
  };
}

/** AdminStore = MyStore + propietario (o null en las tiendas de V1) + número de libros. */
export function toAdminStore(store, books = 0) {
  const owner = store.owner_user_id;
  return {
    ...toMyStore(store),
    owner: owner?._id ? { id: String(owner._id), name: owner.name, email: owner.email } : null,
    books,
  };
}

/** StoreBookItem: la oferta de una librería con su ficha local (FR-021). */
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
    // T111: una oferta nueva sin publicar y el precio que espera la revisión del administrador
    is_listed: storeBook.is_listed !== false,
    pending_price_cents: storeBook.pending_price_cents ?? null,
    local_description: storeBook.local_description ?? null,
    edition_notes: storeBook.edition_notes ?? null,
    item_condition: storeBook.item_condition ?? 'new',
  };
}

export const toNamedEntity = (doc) => ({ id: String(doc._id), name: doc.name });

const idOrNull = (value) => (value ? String(value._id ?? value) : null);

/** StoreApplication del contrato; con withUser incluye al solicitante (listado del admin). */
export function toStoreApplication(application, { withUser = false } = {}) {
  const json = {
    id: String(application._id),
    store_name: application.store_name,
    address: application.address,
    opening_hours: application.opening_hours,
    phone: application.phone,
    message: application.message ?? null,
    status: application.status,
    rejection_reason: application.rejection_reason ?? null,
    store_id: idOrNull(application.store_id),
    decided_at: application.decided_at ?? null,
    created_at: application.created_at,
  };
  if (withUser) {
    const user = application.user_id;
    json.user = user?._id ? { id: String(user._id), name: user.name, email: user.email } : null;
  }
  return json;
}

/** PriceReview del contrato (T111), con la librería y el libro poblados. */
export function toPriceReview(review) {
  const store = review.store_id;
  const book = review.book_id;
  return {
    id: String(review._id),
    kind: review.kind,
    status: review.status,
    store: store?._id ? { id: String(store._id), name: store.name } : null,
    book: book?._id ? { id: String(book._id), title: book.title } : null,
    requested_price_cents: review.requested_price_cents,
    previous_price_cents: review.previous_price_cents ?? null,
    rejection_reason: review.rejection_reason ?? null,
    decided_at: review.decided_at ?? null,
    created_at: review.created_at,
  };
}
