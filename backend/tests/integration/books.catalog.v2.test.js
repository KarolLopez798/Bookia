// Catálogo de V2: ISBN opcional, portada, filtros de disponibilidad y precio, Novedades y ofertas
// solo de librerías activas (FR-010 a FR-012, FR-015 y FR-018; US2; T021)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Book } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createAuthor,
  createBook,
  createGenre,
  createOffer,
  createStore,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let cookie;
let refs;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createAdmin());
  refs = { genre: await createGenre(), author: await createAuthor('Elena Garro') };
});
afterAll(stopDb);

const newBook = (overrides = {}) => ({
  title: 'Los recuerdos del porvenir',
  author_ids: [String(refs.author._id)],
  genre_id: String(refs.genre._id),
  ...overrides,
});
const post = (body) => request(app).post('/api/books').set('Cookie', cookie).send(body);
const titles = (res) => res.body.items.map((book) => book.title);

describe('alta con los campos de V2', () => {
  it('acepta libros sin ISBN ni precio de referencia, y varios sin ISBN conviven', async () => {
    const first = await post(newBook());
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ isbn: null, price_cents: null, cover_url: null });
    const second = await post(newBook({ title: 'La semana de colores', confirm_distinct: true }));
    expect(second.status).toBe(201);
    // Driver nativo: sanitizeFilter neutralizaría el $exists en una consulta de Mongoose
    expect(await Book.collection.countDocuments({ isbn: { $exists: false } })).toBe(2);
  });

  it('dos libros con el mismo ISBN siguen rechazándose', async () => {
    await post(newBook({ isbn: '978-84-376-0494-7' }));
    const res = await post(newBook({ title: 'Otro', isbn: '9788437604947' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ISBN_TAKEN');
    expect(res.body.error.details.existing_book_id).toEqual(expect.any(String));
  });

  it('solo acepta portadas https de los dominios de COVER_HOSTS (T108)', async () => {
    const allowed = 'https://covers.openlibrary.org/b/isbn/9780307474728-M.jpg';
    const insecure = await post(newBook({ cover_url: 'http://covers.openlibrary.org/p.jpg' }));
    expect(insecure.status).toBe(400);
    expect(insecure.body.error.details[0].field).toBe('cover_url');
    // Un dominio que no está en la lista, aunque sea https, ni otro que solo lo contiene
    for (const url of [
      'https://ejemplo.com/p.jpg',
      'https://covers.openlibrary.org.ejemplo.com/p.jpg',
    ]) {
      const res = await post(newBook({ cover_url: url }));
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].message).toMatch(/dominio permitido/);
    }
    const secure = await post(newBook({ cover_url: allowed }));
    expect(secure.body.cover_url).toBe(allowed);
  });

  it('la API responde con la CSP de las portadas y GET /config publica los dominios', async () => {
    const res = await request(app).get('/api/config');
    expect(res.body.cover_hosts).toEqual(['covers.openlibrary.org']);
    expect(res.headers['content-security-policy']).toMatch(
      /img-src 'self' data: https:\/\/covers\.openlibrary\.org/,
    );
    expect(res.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
  });

  it('PATCH con isbn: null quita el ISBN', async () => {
    const { body } = await post(newBook({ isbn: '978-84-376-0494-7' }));
    const res = await request(app)
      .patch(`/api/books/${body.id}`)
      .set('Cookie', cookie)
      .send({ isbn: null, price_cents: null });
    expect(res.status).toBe(200);
    expect(res.body.isbn).toBeNull();
    expect((await Book.findById(body.id).lean()).isbn).toBeUndefined();
  });
});

describe('filtros del catálogo', () => {
  let cheapAndExpensive;
  let soldOut;
  let onlySuspended;

  beforeEach(async () => {
    const active = await createStore({ name: 'Activa' });
    const second = await createStore({ name: 'Segunda' });
    const suspended = await createStore({ name: 'Suspendida', status: 'suspended' });
    cheapAndExpensive = await createBook({ title: 'A con dos precios' });
    soldOut = await createBook({ title: 'B agotado' });
    onlySuspended = await createBook({ title: 'C en tienda suspendida' });
    await createBook({ title: 'D sin ofertas' });
    await createOffer({ store: active, book: cheapAndExpensive, stock: 2, price: 10000 });
    await createOffer({ store: second, book: cheapAndExpensive, stock: 1, price: 30000 });
    await createOffer({ store: active, book: soldOut, stock: 0, price: 20000 });
    await createOffer({ store: suspended, book: onlySuspended, stock: 5, price: 15000 });
  });

  it('sin filtros aparecen todos, con un aviso de disponibilidad', async () => {
    const res = await request(app).get('/api/books');
    expect(res.body.total).toBe(4);
    const byTitle = Object.fromEntries(res.body.items.map((book) => [book.title, book]));
    expect(byTitle['A con dos precios']).toMatchObject({
      is_available: true,
      min_price_cents: 10000,
    });
    expect(byTitle['B agotado']).toMatchObject({ is_available: false, min_price_cents: 20000 });
    expect(byTitle['C en tienda suspendida']).toMatchObject({
      is_available: false,
      min_price_cents: null,
    });
  });

  it('available=true excluye los agotados y los de librerías suspendidas', async () => {
    const res = await request(app).get('/api/books').query({ available: 'true' });
    expect(titles(res)).toEqual(['A con dos precios']);
  });

  it('el rango de precios exige al menos una oferta dentro', async () => {
    const inside = await request(app)
      .get('/api/books')
      .query({ min_price: 15000, max_price: 35000 });
    expect(titles(inside)).toEqual(['A con dos precios', 'B agotado']);
    const between = await request(app)
      .get('/api/books')
      .query({ min_price: 12000, max_price: 18000 });
    expect(titles(between)).toEqual([]);
    const onlyMax = await request(app).get('/api/books').query({ max_price: 10000 });
    expect(titles(onlyMax)).toEqual(['A con dos precios']);
  });

  it('rechaza un rango invertido o precios no enteros', async () => {
    const inverted = await request(app).get('/api/books').query({ min_price: 5, max_price: 1 });
    expect(inverted.status).toBe(400);
    expect(inverted.body.error.details[0].field).toBe('max_price');
    expect((await request(app).get('/api/books').query({ min_price: 'x' })).status).toBe(400);
  });

  it('sort=newest ordena por fecha de alta descendente', async () => {
    const res = await request(app).get('/api/books').query({ sort: 'newest', limit: 2 });
    expect(titles(res)).toEqual(['D sin ofertas', 'C en tienda suspendida']);
  });

  it('la ficha solo muestra ofertas de librerías activas, con can_reserve', async () => {
    const res = await request(app).get(`/api/books/${cheapAndExpensive._id}`);
    expect(res.body.offers.map((offer) => offer.store_name)).toEqual(['Activa', 'Segunda']);
    expect(res.body.offers[0]).toMatchObject({
      price_cents: 10000,
      available: 2,
      can_reserve: true,
      item_condition: 'new',
    });
    const suspendedOnly = await request(app).get(`/api/books/${onlySuspended._id}`);
    expect(suspendedOnly.body.offers).toEqual([]);
    const sold = await request(app).get(`/api/books/${soldOut._id}`);
    expect(sold.body.offers[0]).toMatchObject({ is_sold_out: true, can_reserve: false });
  });
});
