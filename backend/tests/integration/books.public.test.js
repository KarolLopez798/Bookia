// Catálogo público: listado, búsqueda por título y autor, filtros y detalle
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAuthor,
  createBook,
  createGenre,
  createStore,
  createStoreBook,
} from '../helpers/factories.js';

const app = createApp();
const data = {};

beforeAll(async () => {
  await startDb();
  await clearDb();
  data.novela = await createGenre({ name: 'Novela', slug: 'novela' });
  data.ensayo = await createGenre({ name: 'Ensayo', slug: 'ensayo' });
  data.gabo = await createAuthor('Gabriel García Márquez');
  data.paz = await createAuthor('Octavio Paz');
  data.cien = await createBook({
    title: 'Cien años de soledad',
    authors: [data.gabo],
    genre: data.novela,
    price_cents: 39900,
  });
  data.cronica = await createBook({
    title: 'Crónica de una muerte anunciada',
    authors: [data.gabo],
    genre: data.novela,
  });
  data.laberinto = await createBook({
    title: 'El laberinto de la soledad',
    authors: [data.paz],
    genre: data.ensayo,
  });
  data.shared = await createBook({ title: 'Obra conjunta', authors: [data.paz, data.gabo] });
  data.store = await createStore({ name: 'B Tienda' });
  data.other = await createStore({ name: 'A Tienda' });
  await createStoreBook({ store: data.store, book: data.cien, stock: 3, store_price_cents: 35000 });
  // V2: toda oferta lleva el precio de la librería (FR-021); ya no hereda el de referencia
  await createStoreBook({
    store: data.other,
    book: data.cien,
    stock: 2,
    reserved_count: 2,
    store_price_cents: 39900,
  });
});
afterAll(stopDb);

const titles = (res) => res.body.items.map((book) => book.title);

describe('GET /api/books', () => {
  it('lista paginado y ordenado por título', async () => {
    const res = await request(app).get('/api/books?limit=2');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 2, total: 4, total_pages: 2 });
    expect(titles(res)).toEqual(['Cien años de soledad', 'Crónica de una muerte anunciada']);
    expect(res.body.items[0].authors).toEqual([
      { id: String(data.gabo._id), name: 'Gabriel García Márquez' },
    ]);
    expect(res.body.items[0].genre).toMatchObject({ slug: 'novela' });
  });

  it('busca por título sin mayúsculas ni tildes', async () => {
    for (const q of ['CIEN AÑOS', 'cien anos']) {
      const res = await request(app).get('/api/books').query({ q });
      expect(titles(res)).toEqual(['Cien años de soledad']);
    }
  });

  it('busca por nombre de autor, también en libros con varios autores', async () => {
    const res = await request(app).get('/api/books').query({ q: 'garcia marq' });
    expect(titles(res)).toEqual([
      'Cien años de soledad',
      'Crónica de una muerte anunciada',
      'Obra conjunta',
    ]);
  });

  it('filtra por autor y por género, y combina filtros con la búsqueda', async () => {
    const byAuthor = await request(app)
      .get('/api/books')
      .query({ author_id: String(data.paz._id) });
    expect(titles(byAuthor)).toEqual(['El laberinto de la soledad', 'Obra conjunta']);
    const combined = await request(app).get('/api/books').query({ genre: 'novela', q: 'soledad' });
    expect(titles(combined)).toEqual(['Cien años de soledad']);
    const missing = await request(app).get('/api/books').query({ genre: 'no-existe' });
    expect(missing.body).toMatchObject({ items: [], total: 0 });
  });

  it('trata los caracteres especiales como texto literal', async () => {
    const res = await request(app).get('/api/books').query({ q: '.*(' });
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
  });

  it('no admite operadores de MongoDB ni parámetros no válidos', async () => {
    // El parser "simple" de Express 5 no crea objetos anidados: la clave se ignora
    const injected = await request(app).get('/api/books?q[$ne]=x');
    expect(injected.status).toBe(200);
    expect(injected.body.total).toBe(4);
    const repeated = await request(app).get('/api/books?q=a&q=b');
    expect(repeated.status).toBe(400);
    const badLimit = await request(app).get('/api/books?limit=500');
    expect(badLimit.status).toBe(400);
  });
});

describe('GET /api/books/:id', () => {
  it('devuelve el detalle con la disponibilidad por tienda', async () => {
    const res = await request(app).get(`/api/books/${data.cien._id}`);
    expect(res.status).toBe(200);
    expect(res.body.offers.map((offer) => offer.store_name)).toEqual(['A Tienda', 'B Tienda']);
    expect(res.body.offers[0]).toMatchObject({
      price_cents: 39900,
      available: 0,
      is_sold_out: true,
    });
    expect(res.body.offers[1]).toMatchObject({
      price_cents: 35000,
      available: 3,
      is_sold_out: false,
    });
    expect(res.body).toMatchObject({ publisher: null, publication_year: null });
  });

  it('un libro sin tiendas devuelve offers vacío', async () => {
    const res = await request(app).get(`/api/books/${data.laberinto._id}`);
    expect(res.body.offers).toEqual([]);
  });

  it('responde 404 si no existe y 400 si el id está mal formado', async () => {
    expect((await request(app).get('/api/books/64b000000000000000000000')).status).toBe(404);
    expect((await request(app).get('/api/books/no-es-un-id')).status).toBe(400);
  });
});

describe('configuración pública', () => {
  it('GET /api/config devuelve la moneda y GET /api/genres los géneros ordenados', async () => {
    const config = await request(app).get('/api/config');
    expect(config.body.currency).toBe('MXN');
    const genres = await request(app).get('/api/genres');
    const names = genres.body.map((genre) => genre.name);
    expect(names).toEqual([...names].sort());
    expect(names).toEqual(expect.arrayContaining(['Ensayo', 'Novela']));
    expect(genres.body[0]).toEqual({ id: expect.any(String), name: 'Ensayo', slug: 'ensayo' });
  });
});
