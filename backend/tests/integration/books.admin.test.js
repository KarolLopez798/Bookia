// Gestión de libros por el administrador: validaciones, referencias, auditoría y cascada
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Book, StoreBook } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createAuthor,
  createGenre,
  createPublisher,
  createStore,
  createStoreBook,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let cookie;
let refs;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createAdmin());
  refs = {
    genre: await createGenre(),
    authorA: await createAuthor('Terry Pratchett'),
    authorB: await createAuthor('Neil Gaiman'),
    publisher: await createPublisher('Timun Mas'),
  };
});
afterAll(stopDb);

const validBook = () => ({
  title: 'Buenos presagios',
  author_ids: [String(refs.authorA._id), String(refs.authorB._id)],
  genre_id: String(refs.genre._id),
  publisher_id: String(refs.publisher._id),
  isbn: '978-84-450-7673-6',
  price_cents: 34900,
  publication_year: 1990,
});

const post = (body) => request(app).post('/api/books').set('Cookie', cookie).send(body);

describe('POST /api/books', () => {
  it('crea el libro con sus referencias y lo audita', async () => {
    const res = await post(validBook());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      isbn: '9788445076736',
      authors: [{ name: 'Terry Pratchett' }, { name: 'Neil Gaiman' }],
      publisher: { name: 'Timun Mas' },
      offers: [],
    });
    const audit = await AuditLog.findOne({ entity_type: 'book', action: 'create' }).lean();
    expect(audit.entity_label).toBe('Buenos presagios');
    expect(audit.after).not.toHaveProperty('title_search');
    const list = await request(app).get('/api/books').query({ q: 'gaiman' });
    expect(list.body.total).toBe(1);
  });

  it('rechaza un ISBN repetido con o sin guiones', async () => {
    await post(validBook());
    const res = await post({ ...validBook(), isbn: '9788445076736' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ISBN_TAKEN');
  });

  it('valida los campos y devuelve el detalle de cada uno', async () => {
    const res = await post({
      ...validBook(),
      isbn: '9788445076730',
      price_cents: 10.5,
      author_ids: [],
      extra: 'no permitido',
    });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((detail) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['isbn', 'price_cents', 'author_ids']));
  });

  it('el precio de referencia no puede superar $10,000 (T110)', async () => {
    const res = await post({ ...validBook(), price_cents: 1_000_001 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('price_cents');
  });

  it('rechaza referencias que no existen', async () => {
    const missing = '64b000000000000000000000';
    const res = await post({
      ...validBook(),
      author_ids: [missing],
      genre_id: missing,
      publisher_id: missing,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((detail) => detail.field).sort()).toEqual([
      'author_ids',
      'genre_id',
      'publisher_id',
    ]);
    expect(await Book.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
  });
});

describe('PATCH, deletionImpact y DELETE /api/books/:id', () => {
  it('actualiza, recalcula la búsqueda por autor y audita before y after', async () => {
    const { body: created } = await post(validBook());
    const res = await request(app)
      .patch(`/api/books/${created.id}`)
      .set('Cookie', cookie)
      .send({ author_ids: [String(refs.authorB._id)], publisher_id: null, title: 'Good Omens' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'Good Omens', publisher: null });
    const byOldAuthor = await request(app).get('/api/books').query({ q: 'pratchett' });
    expect(byOldAuthor.body.total).toBe(0);
    const audit = await AuditLog.findOne({ action: 'update' }).lean();
    expect(audit.before.title).toBe('Buenos presagios');
    expect(audit.after.title).toBe('Good Omens');
  });

  it('publication_year: null quita el año y un año inválido sigue rechazándose', async () => {
    const { body: created } = await post(validBook());
    expect(created.publication_year).toBe(1990);
    const cleared = await request(app)
      .patch(`/api/books/${created.id}`)
      .set('Cookie', cookie)
      .send({ publication_year: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.publication_year).toBeNull();
    const invalid = await request(app)
      .patch(`/api/books/${created.id}`)
      .set('Cookie', cookie)
      .send({ publication_year: 1200 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].field).toBe('publication_year');
  });

  it('exige al menos un campo y responde 404 si el libro no existe', async () => {
    const { body: created } = await post(validBook());
    const empty = await request(app)
      .patch(`/api/books/${created.id}`)
      .set('Cookie', cookie)
      .send({});
    expect(empty.status).toBe(400);
    const missing = await request(app)
      .patch('/api/books/64b000000000000000000000')
      .set('Cookie', cookie)
      .send({ title: 'X' });
    expect(missing.status).toBe(404);
  });

  it('borra en cascada sus asociaciones y deja 3 entradas de auditoría del libro', async () => {
    const { body: created } = await post(validBook());
    await request(app)
      .patch(`/api/books/${created.id}`)
      .set('Cookie', cookie)
      .send({ price_cents: 30000 });
    const store = await createStore();
    await createStoreBook({ store, book: { _id: created.id } });

    const impact = await request(app)
      .get(`/api/books/${created.id}/deletionImpact`)
      .set('Cookie', cookie);
    expect(impact.body).toEqual({
      stores: 1,
      active_reservations: 0,
      favorites: 0,
      reviews: 0,
    });

    const res = await request(app).delete(`/api/books/${created.id}`).set('Cookie', cookie);
    expect(res.status).toBe(204);
    expect(await StoreBook.countDocuments()).toBe(0);
    const actions = await AuditLog.find({ entity_type: 'book' })
      .sort({ created_at: 1, _id: 1 })
      .lean();
    expect(actions.map((entry) => entry.action)).toEqual(['create', 'update', 'delete']);
    expect(await AuditLog.countDocuments({ entity_type: 'store_book', action: 'delete' })).toBe(1);
    expect((await request(app).get(`/api/books/${created.id}`)).status).toBe(404);
    expect(
      (await request(app).delete(`/api/books/${created.id}`).set('Cookie', cookie)).status,
    ).toBe(404);
  });

  it('la auditoría es inmutable desde Mongoose', async () => {
    await post(validBook());
    await expect(AuditLog.updateOne({}, { action: 'delete' })).rejects.toThrow(/inmutable/);
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/inmutable/);
  });
});
