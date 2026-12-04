// Fábricas de datos de prueba y utilidades de sesión
import bcrypt from 'bcrypt';
import request from 'supertest';
import {
  Author,
  Book,
  Favorite,
  Genre,
  Publisher,
  Reservation,
  Review,
  Store,
  StoreBook,
  User,
} from '../../src/models/index.js';
import { buildAuthorSearch } from '../../src/services/bookRefsService.js';
import { refreshBookOffers } from '../../src/services/offerStatsService.js';
import { recomputeBookRating } from '../../src/services/ratingService.js';

let sequence = 0;
const next = () => ++sequence;

export const PASSWORD = 'Password123';

/** Genera un ISBN-13 válido a partir de un número. */
export function makeIsbn13(seed) {
  const base = `978${String(seed).padStart(9, '0')}`;
  const sum = [...base].reduce((acc, char, index) => acc + Number(char) * (index % 2 ? 3 : 1), 0);
  return `${base}${(10 - (sum % 10)) % 10}`;
}

export async function createUser(overrides = {}) {
  const n = next();
  return User.create({
    name: `Usuario ${n}`,
    email: `usuario${n}@prueba.dev`,
    password_hash: await bcrypt.hash(PASSWORD, 10),
    // Confirmada por defecto: la mayoría de las pruebas no tratan de la verificación (V3)
    email_verified_at: new Date(),
    ...overrides,
  });
}

export const createAdmin = (overrides = {}) => createUser({ role: 'admin', ...overrides });

/** Lector: el rol por defecto de las cuentas registradas (FR-001). */
export const createReader = (overrides = {}) => createUser({ role: 'user', ...overrides });

/** Cuenta de librería sin establecimiento (sus rutas de librería responden 403 NO_STORE). */
export const createStoreAccount = (overrides = {}) => createUser({ role: 'store', ...overrides });

/** Cuenta de librería con su establecimiento (owner_user_id). Devuelve {user, store}. */
export async function createStoreOwner({ store: storeOverrides = {}, ...overrides } = {}) {
  const user = await createStoreAccount(overrides);
  const store = await createStore({ owner_user_id: user._id, ...storeOverrides });
  return { user, store };
}

/** Inicia sesión y devuelve la cabecera Cookie (supertest no reenvía cookies Secure por HTTP). */
export async function loginAs(app, user, password = PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ email: user.email, password });
  if (res.status !== 200) throw new Error(`Inicio de sesión fallido: ${res.status}`);
  return res.headers['set-cookie'].map((cookie) => cookie.split(';')[0]).join('; ');
}

export function createGenre(overrides = {}) {
  const n = next();
  return Genre.create({ name: `Género ${n}`, slug: `genero-${n}`, ...overrides });
}

export const createAuthor = (name = `Autor ${next()}`) => Author.create({ name });

export const createPublisher = (name = `Editorial ${next()}`) => Publisher.create({ name });

export async function createBook({ authors, genre, ...overrides } = {}) {
  const bookAuthors = authors ?? [await createAuthor()];
  const author_ids = bookAuthors.map((author) => author._id);
  const n = next();
  return Book.create({
    title: `Libro ${n}`,
    author_ids,
    author_search: buildAuthorSearch(author_ids, bookAuthors),
    genre_id: (genre ?? (await createGenre()))._id,
    isbn: makeIsbn13(n),
    price_cents: 10000,
    ...overrides,
  });
}

export function createStore(overrides = {}) {
  return Store.create({
    name: `Tienda ${next()}`,
    address: 'Dirección de prueba, Centro, 73160 Huauchinango, Pue.',
    opening_hours: 'L–V 9:00–18:00',
    ...overrides,
  });
}

export function createStoreBook({ store, book, ...overrides }) {
  return StoreBook.create({
    store_id: store._id,
    book_id: book._id,
    stock: 3,
    store_price_cents: 10000,
    ...overrides,
  });
}

/** Oferta de una librería con los resúmenes del libro ya recalculados. */
export async function createOffer({ store, book, stock = 3, price = 10000, ...overrides }) {
  const offer = await createStoreBook({
    store,
    book,
    stock,
    store_price_cents: price,
    ...overrides,
  });
  await refreshBookOffers(book._id);
  return offer;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reserva insertada directamente (sin la API) con los contadores coherentes: una activa suma una
 * a active_reservations del lector y una aceptada retiene una unidad de la oferta (research V2-R7).
 * La oferta del libro en la tienda debe existir si la reserva está aceptada.
 */
export async function createReservation({ reader, store, book, status = 'pending', ...overrides }) {
  const now = new Date();
  const active = status === 'pending' || status === 'accepted';
  const accepted = status === 'accepted';
  const deadline = new Date(now.getTime() + (store.pickup_window_days ?? 3) * DAY_MS);
  const reservation = await Reservation.create({
    user_id: reader._id,
    book_id: book._id,
    store_id: store._id,
    book_title: book.title,
    store_name: store.name,
    store_address: store.address,
    price_cents: 10000,
    status,
    is_active: active,
    expires_at: !active ? null : accepted ? deadline : new Date(now.getTime() + 7 * DAY_MS),
    accepted_at: accepted ? now : null,
    pickup_deadline: accepted ? deadline : null,
    ...overrides,
  });
  if (active) await User.updateOne({ _id: reader._id }, { $inc: { active_reservations: 1 } });
  if (accepted) {
    await StoreBook.updateOne(
      { store_id: store._id, book_id: book._id },
      { $inc: { reserved_count: 1 } },
    );
    await refreshBookOffers(book._id);
  }
  return reservation;
}

/** Reseña insertada directamente, con la calificación del libro ya recalculada. */
export async function createReview({ reader, book, rating = 4, status = 'visible', ...overrides }) {
  const review = await Review.create({
    user_id: reader._id,
    book_id: book._id,
    author_name: reader.name,
    rating,
    comment: `Comentario ${next()}`,
    status,
    ...overrides,
  });
  await recomputeBookRating(book._id);
  return review;
}

/** Favoritos de varios lectores sobre un libro, con favorites_count coherente. */
export async function addFavorites(book, readers) {
  await Favorite.insertMany(readers.map((reader) => ({ user_id: reader._id, book_id: book._id })));
  await Book.updateOne({ _id: book._id }, { $inc: { favorites_count: readers.length } });
}
