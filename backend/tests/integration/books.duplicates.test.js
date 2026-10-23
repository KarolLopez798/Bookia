// Detección de duplicados al dar de alta libros (FR-016, US3 escenarios 5 y 6; T022)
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
  loginAs,
  makeIsbn13,
} from '../helpers/factories.js';

const app = createApp();
let cookie;
let gabo;
let genre;
let existing;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createAdmin());
  gabo = await createAuthor('Gabriel García Márquez');
  genre = await createGenre();
  existing = await createBook({
    title: 'Cien años de soledad',
    authors: [gabo],
    genre,
    isbn: makeIsbn13(9001),
  });
});
afterAll(stopDb);

const candidate = (overrides = {}) => ({
  title: 'Cien Años de Soledad',
  author_ids: [String(gabo._id)],
  genre_id: String(genre._id),
  ...overrides,
});
const post = (body) => request(app).post('/api/books').set('Cookie', cookie).send(body);

describe('GET /api/books/duplicates', () => {
  it('encuentra el ISBN con guiones y las coincidencias por título y autor', async () => {
    const isbn = makeIsbn13(9001);
    const byIsbn = await request(app)
      .get('/api/books/duplicates')
      .set('Cookie', cookie)
      .query({ isbn: `${isbn.slice(0, 3)}-${isbn.slice(3)}`, title: 'Otro' });
    expect(byIsbn.status).toBe(200);
    expect(byIsbn.body.candidates[0]).toMatchObject({
      match: 'isbn',
      book: { id: String(existing._id), title: 'Cien años de soledad' },
    });

    const exact = await request(app)
      .get('/api/books/duplicates')
      .set('Cookie', cookie)
      .query({ title: 'CIEN AÑOS DE SOLEDAD', author_names: 'Gabriel García Márquez' });
    expect(exact.body.candidates.map(({ match }) => match)).toEqual(['exact']);

    const similar = await request(app)
      .get('/api/books/duplicates')
      .set('Cookie', cookie)
      .query({ title: 'Cien años', author_names: 'gabriel garcia marquez' });
    expect(similar.body.candidates.map(({ match }) => match)).toEqual(['similar']);
  });

  it('exige el título', async () => {
    const res = await request(app).get('/api/books/duplicates').set('Cookie', cookie);
    expect(res.status).toBe(400);
  });

  it('quita los autores repetidos y no admite más de 10 (revisión de seguridad de M3)', async () => {
    const repeated = await request(app)
      .get('/api/books/duplicates')
      .query({ title: 'x', author_names: Array(300).fill('qx').join(',') })
      .set('Cookie', cookie);
    expect(repeated.status).toBe(200);
    const tooMany = await request(app)
      .get('/api/books/duplicates')
      .query({ title: 'x', author_names: Array.from({ length: 11 }, (_, i) => `a${i}`).join(',') })
      .set('Cookie', cookie);
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.details[0].field).toBe('author_names');
  });
});

describe('POST /api/books con posibles duplicados', () => {
  it('un ISBN existente se rechaza y devuelve el libro existente', async () => {
    const res = await post(candidate({ title: 'Título distinto', isbn: makeIsbn13(9001) }));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'ISBN_TAKEN',
      details: { existing_book_id: String(existing._id) },
    });
  });

  it('sin ISBN y con coincidencias pide confirmación sin crear nada', async () => {
    const res = await post(candidate());
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('POSSIBLE_DUPLICATES');
    expect(res.body.error.details.candidates).toEqual([
      expect.objectContaining({
        match: 'exact',
        book: expect.objectContaining({ id: String(existing._id) }),
      }),
    ]);
    expect(await Book.countDocuments()).toBe(1);
  });

  it('con confirm_distinct crea el libro y no toca el existente', async () => {
    const before = await Book.findById(existing._id).lean();
    const res = await post(candidate({ confirm_distinct: true }));
    expect(res.status).toBe(201);
    expect(res.body).not.toHaveProperty('confirm_distinct');
    expect(await Book.countDocuments()).toBe(2);
    const after = await Book.findById(existing._id).lean();
    expect(after).toEqual(before);
  });

  it('un título sin coincidencias se crea directamente', async () => {
    const res = await post(candidate({ title: 'El otoño del patriarca' }));
    expect(res.status).toBe(201);
  });
});
