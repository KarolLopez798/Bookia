// Rendimiento (T098; T129 de V1 adaptada): con 10 000 libros, 500 librerías, 200 lectores, 5 000
// reservas y 20 000 reseñas, ninguna consulta de los listados principales recorre una colección
// entera (COLLSCAN) y la mediana de 10 peticiones de cada uno baja de 200 ms.
//
// En lugar de repetir aquí los filtros de cada controlador, se activa el profiler de MongoDB
// (nivel 2) y se lanzan las peticiones HTTP reales: así entran también los countDocuments de la
// paginación, los populate y las consultas auxiliares de cada endpoint
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { normalizeSearch } from '../../src/utils/normalizeSearch.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createAdmin, createReader, createStoreOwner, loginAs } from '../helpers/factories.js';

const app = createApp();
const COUNTS = { books: 10_000, stores: 500, readers: 200, reservations: 5_000, reviews: 20_000 };
const OFFERS_PER_STORE = 20;
const GENRES = 12;
const AUTHORS = 1_000;
const AUDIT_ENTRIES = 20_000;
const REQUESTS_PER_ENDPOINT = 10;
const MEDIAN_LIMIT_MS = 200;

const oid = () => new mongoose.Types.ObjectId();
const DAY_MS = 24 * 60 * 60 * 1000;
const [cookies, ids] = [{}, {}];

/** Inserta en lotes con el driver nativo: miles de documentos sin el coste de validar cada uno. */
async function bulkInsert(collection, docs, batch = 5_000) {
  for (let start = 0; start < docs.length; start += batch) {
    await mongoose.connection.db
      .collection(collection)
      .insertMany(docs.slice(start, start + batch));
  }
}

// Casi todas visibles; algunas ocultas, eliminadas o borradas
function reviewStatus(i, now) {
  if (i % 13 === 0) return { status: 'hidden' };
  if (i % 17 === 0) return { status: 'removed', removed_at: new Date(now - i * 1_000) };
  if (i % 19 === 0) return { status: 'deleted', deleted_at: new Date(now - i * 1_000) };
  return { status: 'visible' };
}

async function seedVolume() {
  const now = Date.now();
  const genres = Array.from({ length: GENRES }, (_, i) => ({
    _id: oid(),
    name: `Género ${i}`,
    slug: `genero-${i}`,
  }));
  const authors = Array.from({ length: AUTHORS }, (_, i) => ({
    _id: oid(),
    name: `Autor ${i}`,
    name_search: normalizeSearch(`Autor ${i}`),
  }));
  const books = Array.from({ length: COUNTS.books }, (_, i) => {
    const author = authors[i % AUTHORS];
    const users = i % 7;
    const title = `Libro ${String(i).padStart(5, '0')}`;
    return {
      _id: oid(),
      title,
      title_search: normalizeSearch(title),
      author_ids: [author._id],
      author_search: normalizeSearch(author.name),
      genre_id: genres[i % GENRES]._id,
      offer_prices: [],
      available_offers: 0,
      min_price_cents: null,
      favorites_count: i % 11,
      rating_avg: users ? 1 + (i % 5) : null,
      rating_users: users,
      reviews_count: users,
      created_at: new Date(now - i * 60_000),
      updated_at: new Date(now - i * 60_000),
    };
  });
  // La primera librería es la de la cuenta con sesión; las demás, tiendas sin propietario
  const stores = [ids.store, ...Array.from({ length: COUNTS.stores - 1 }, () => oid())];
  await bulkInsert(
    'stores',
    stores.slice(1).map((_id, i) => ({
      _id,
      name: `Tienda ${String(i).padStart(3, '0')}`,
      address: 'Centro, 73160 Huauchinango, Pue.',
      opening_hours: 'L–V 9–18',
      status: 'active',
      owner_user_id: null,
      pickup_window_days: 3,
    })),
  );
  const offers = [];
  for (const [s, storeId] of stores.entries()) {
    for (let k = 0; k < OFFERS_PER_STORE; k += 1) {
      const book = books[(s * OFFERS_PER_STORE + k) % COUNTS.books];
      const price = 10_000 + ((s + k) % 40) * 500;
      offers.push({
        _id: oid(),
        store_id: storeId,
        book_id: book._id,
        stock: 3,
        reserved_count: 0,
        store_price_cents: price,
        is_listed: true,
        pending_price_cents: null,
        item_condition: 'new',
      });
      book.offer_prices.push(price);
      book.available_offers += 1;
      book.min_price_cents = Math.min(book.min_price_cents ?? price, price);
    }
  }
  const readers = [
    ids.reader,
    ...Array.from({ length: COUNTS.readers - 1 }, (_, i) => ({
      _id: oid(),
      name: `Lector ${i}`,
      email: `lector${i}@rendimiento.dev`,
      // Nunca inician sesión: el hash no corresponde a ninguna contraseña
      password_hash: 'x'.repeat(60),
      role: 'user',
      status: 'active',
      token_version: 0,
      active_reservations: 0,
      failed_login_count: 0,
    })),
  ];
  await bulkInsert('users', readers.slice(1));
  const STATUSES = ['pending', 'accepted', 'rejected', 'cancelled', 'expired', 'picked_up'];
  const reservations = Array.from({ length: COUNTS.reservations }, (_, i) => {
    const status = STATUSES[i % STATUSES.length];
    const active = status === 'pending' || status === 'accepted';
    return {
      _id: oid(),
      user_id: readers[i % COUNTS.readers]._id,
      // Libro distinto en cada reserva: el índice único parcial de las activas no choca
      book_id: books[i]._id,
      store_id: stores[i % COUNTS.stores],
      book_title: books[i].title,
      store_name: 'Tienda',
      store_address: 'Centro',
      price_cents: 10_000,
      status,
      is_active: active,
      expires_at: active ? new Date(now + 3 * DAY_MS) : null,
      created_at: new Date(now - i * 30_000),
      updated_at: new Date(now - i * 30_000),
    };
  });
  const reviews = Array.from({ length: COUNTS.reviews }, (_, i) => ({
    _id: oid(),
    user_id: readers[i % COUNTS.readers]._id,
    book_id: books[i % 2_000]._id,
    author_name: 'Lector',
    rating: 1 + (i % 5),
    comment: `Reseña ${i}`,
    ...reviewStatus(i, now),
    edited_at: null,
    created_at: new Date(now - i * 10_000),
    updated_at: new Date(now - i * 10_000),
  }));
  const ENTITY_TYPES = ['book', 'store', 'store_book', 'reservation', 'review', 'user'];
  const audit = Array.from({ length: AUDIT_ENTRIES }, (_, i) => ({
    _id: oid(),
    user_id: i % 4 ? ids.admin : null,
    action: 'update',
    entity_type: ENTITY_TYPES[i % ENTITY_TYPES.length],
    entity_id: oid(),
    entity_label: `Entrada ${i}`,
    before: null,
    after: null,
    created_at: new Date(now - i * 5_000),
  }));
  await bulkInsert('genres', genres);
  await bulkInsert('authors', authors);
  await bulkInsert('books', books);
  await bulkInsert('store_books', offers);
  await bulkInsert('reservations', reservations);
  await bulkInsert('reviews', reviews);
  await bulkInsert('audit_logs', audit);
  return { book: books[0], author: authors[3] };
}

let endpoints;

beforeAll(async () => {
  await startDb();
  await clearDb();
  const reader = await createReader();
  const owner = await createStoreOwner({ store: { name: 'Tienda con sesión' } });
  const admin = await createAdmin();
  ids.reader = { _id: reader._id };
  ids.store = owner.store._id;
  ids.admin = admin._id;
  const { book, author } = await seedVolume();
  cookies.reader = await loginAs(app, reader);
  cookies.store = await loginAs(app, owner.user);
  cookies.admin = await loginAs(app, admin);

  const catalog = (query) => ['/api/books', query, null];
  endpoints = [
    catalog({}),
    catalog({ q: 'libro 012' }),
    catalog({ genre: 'genero-3' }),
    catalog({ author_id: String(author._id) }),
    catalog({ available: 'true' }),
    catalog({ min_price: 12_000, max_price: 15_000 }),
    catalog({ sort: 'newest' }),
    catalog({
      q: 'libro',
      genre: 'genero-5',
      available: 'true',
      min_price: 10_000,
      max_price: 20_000,
    }),
    [`/api/books/${book._id}`, {}, null],
    [`/api/books/${book._id}/reviews`, {}, null],
    ['/api/rankings/popular', {}, null],
    ['/api/rankings/topRated', {}, null],
    ['/api/reservations/mine', {}, 'reader'],
    ['/api/reservations/mine', { status: 'pending' }, 'reader'],
    ['/api/myStore/reservations', {}, 'store'],
    ['/api/myStore/reservations', { status: 'pending' }, 'store'],
    ['/api/auditLogs', {}, 'admin'],
    ['/api/auditLogs', { entity_type: 'reservation' }, 'admin'],
    ['/api/admin/reviewStats', { sort: 'rating' }, 'admin'],
    ['/api/favorites', {}, 'reader'],
    ['/api/notifications', {}, 'reader'],
    ['/api/reviews/mine', {}, 'reader'],
    ['/api/me/notificationSettings', {}, 'reader'],
    ['/api/admin/users', {}, 'admin'],
    ['/api/admin/users', { role: 'user', status: 'active' }, 'admin'],
    ['/api/admin/reviews/removed', {}, 'admin'],
  ];
}, 600_000);
afterAll(stopDb);

const call = ([path, query, role]) => {
  const req = request(app).get(path).query(query);
  return role ? req.set('Cookie', cookies[role]) : req;
};
const label = ([path, query]) => `${path}?${new URLSearchParams(query)}`;

describe('rendimiento con el volumen de T098', () => {
  it('los datos tienen el volumen pedido', async () => {
    const db = mongoose.connection.db;
    expect(await db.collection('books').countDocuments()).toBe(COUNTS.books);
    expect(await db.collection('stores').countDocuments()).toBe(COUNTS.stores);
    expect(await db.collection('users').countDocuments({ role: 'user' })).toBe(COUNTS.readers);
    expect(await db.collection('reservations').countDocuments()).toBe(COUNTS.reservations);
    expect(await db.collection('reviews').countDocuments()).toBe(COUNTS.reviews);
  });

  it('ninguna consulta de los listados hace COLLSCAN', async () => {
    const db = mongoose.connection.db;
    await db.command({ profile: 0 });
    await db
      .collection('system.profile')
      .drop()
      .catch(() => {});
    await db.createCollection('system.profile', { capped: true, size: 64 * 1024 * 1024 });
    await db.command({ profile: 2 });
    for (const endpoint of endpoints) {
      const res = await call(endpoint);
      expect(res.status, label(endpoint)).toBe(200);
    }
    await db.command({ profile: 0 });
    const scans = await db
      .collection('system.profile')
      .find({ planSummary: /COLLSCAN/, ns: { $not: /\.system\./ } })
      .project({ ns: 1, op: 1, command: 1, planSummary: 1 })
      .toArray();
    const summary = scans.map(({ ns, op, command }) => `${op} ${ns} ${JSON.stringify(command)}`);
    expect(summary).toEqual([]);
  }, 120_000);

  it(`la mediana de ${REQUESTS_PER_ENDPOINT} peticiones baja de ${MEDIAN_LIMIT_MS} ms`, async () => {
    const slow = [];
    const medians = {};
    for (const endpoint of endpoints) {
      const times = [];
      for (let i = 0; i < REQUESTS_PER_ENDPOINT; i += 1) {
        const start = performance.now();
        await call(endpoint);
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      const median = (times[4] + times[5]) / 2;
      medians[label(endpoint)] = Number(median.toFixed(1));
      if (median >= MEDIAN_LIMIT_MS) slow.push(`${label(endpoint)}: ${median.toFixed(0)} ms`);
    }
    // PERF_REPORT=1 imprime las medianas para el informe; sin él, la suite no muestra nada
    if (process.env.PERF_REPORT) {
      for (const [name, ms] of Object.entries(medians)) console.info(`MEDIANA ${ms} ms  ${name}`);
    }
    expect(slow).toEqual([]);
  }, 300_000);
});
