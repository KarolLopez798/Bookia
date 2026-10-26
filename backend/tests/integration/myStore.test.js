// «Mi librería»: datos, inventario con ficha local y alta de libros por una librería (T040, US3).
// Incluye los casos de inventario de V1 trasladados desde stores.test.js (T105)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Book, Store, StoreBook } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createBook,
  createGenre,
  createAuthor,
  createStoreAccount,
  createStoreOwner,
  createStoreBook,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let owner;
let cookie;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  owner = await createStoreOwner({ store: { name: 'La Esquina' } });
  cookie = await loginAs(app, owner.user);
});
afterAll(stopDb);

const api = (method, path = '') =>
  request(app)[method](`/api/myStore${path}`).set('Cookie', cookie);

describe('GET y PATCH /api/myStore', () => {
  it('devuelve la tienda de la sesión y edita horario, teléfono y plazo con auditoría', async () => {
    const res = await api('get');
    expect(res.body).toMatchObject({
      id: String(owner.store._id),
      name: 'La Esquina',
      status: 'active',
      pickup_window_days: 3,
      suspension_reason: null,
    });
    const edited = await api('patch').send({ opening_hours: 'L–S 8–20', pickup_window_days: 5 });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ opening_hours: 'L–S 8–20', pickup_window_days: 5 });
    expect(await AuditLog.countDocuments({ entity_type: 'store', action: 'update' })).toBe(1);
  });

  it('valida el plazo de recogida (1 a 14) y no deja cambiar nombre ni propietario', async () => {
    for (const days of [0, 15, 2.5]) {
      expect((await api('patch').send({ pickup_window_days: days })).status).toBe(400);
    }
    expect((await api('patch').send({ name: 'Otra' })).status).toBe(400);
    expect((await api('patch').send({ owner_user_id: String(owner.user._id) })).status).toBe(400);
    expect((await api('patch').send({})).status).toBe(400);
  });

  it('una cuenta de librería sin tienda recibe 403 NO_STORE', async () => {
    const orphan = await createStoreAccount();
    const res = await request(app)
      .get('/api/myStore')
      .set('Cookie', await loginAs(app, orphan));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_STORE');
  });
});

describe('inventario /api/myStore/books', () => {
  it('añade, edita la ficha local, busca y retira ofertas; la ficha pública lo refleja', async () => {
    const book = await createBook({ title: 'Pedro Páramo', price_cents: 20000 });
    const added = await api('post', '/books').send({
      book_id: String(book._id),
      stock: 5,
      store_price_cents: 18900,
      edition_notes: 'Tapa blanda, 2019',
    });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({
      stock: 5,
      available: 5,
      store_price_cents: 18900,
      edition_notes: 'Tapa blanda, 2019',
      item_condition: 'new',
    });
    // refreshBookOffers en la misma transacción: la ficha pública y los resúmenes cambian
    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.offers[0]).toMatchObject({ price_cents: 18900, available: 5 });
    expect((await Book.findById(book._id)).min_price_cents).toBe(18900);

    const repeated = await api('post', '/books').send({
      book_id: String(book._id),
      stock: 1,
      store_price_cents: 100,
    });
    expect(repeated.body.error.code).toBe('ALREADY_ASSOCIATED');

    const local = await api('patch', `/books/${book._id}`).send({
      local_description: 'Ejemplar firmado',
      item_condition: 'used',
      store_price_cents: 15000,
    });
    expect(local.body).toMatchObject({
      local_description: 'Ejemplar firmado',
      item_condition: 'used',
    });
    // La ficha global no cambia
    expect((await Book.findById(book._id).lean()).description).toBeUndefined();
    expect((await Book.findById(book._id)).min_price_cents).toBe(15000);

    const search = await api('get', '/books?q=paramo');
    expect(search.body.items.map((item) => item.title)).toEqual(['Pedro Páramo']);
    expect((await api('get', '/books?q=zzz')).body.total).toBe(0);

    expect((await api('delete', `/books/${book._id}`)).status).toBe(204);
    expect((await Book.findById(book._id)).min_price_cents).toBeNull();
    const audited = await AuditLog.find({ entity_type: 'store_book' })
      .sort({ created_at: 1, _id: 1 })
      .lean();
    expect(audited.map((entry) => entry.action)).toEqual(['create', 'update', 'delete']);
    // H8: el registro nombra el libro por su título, también al retirarlo
    expect(audited.map((entry) => entry.entity_label)).toEqual(
      Array(3).fill('Pedro Páramo @ La Esquina'),
    );
  });

  it('el stock admite como mucho 50 unidades y el precio como mucho $10,000 (T109 y T110)', async () => {
    const book = await createBook();
    const add = (body) => api('post', '/books').send({ book_id: String(book._id), ...body });
    expect((await add({ stock: 51, store_price_cents: 100 })).status).toBe(400);
    expect((await add({ stock: 1, store_price_cents: 1_000_001 })).status).toBe(400);
    expect((await add({ stock: 50, store_price_cents: 1_000 })).status).toBe(201);
    const tooMany = await api('patch', `/books/${book._id}`).send({ stock: 51 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.details[0].field).toBe('stock');
  });

  it('el precio de la librería es obligatorio y no se puede quitar (FR-021)', async () => {
    const book = await createBook();
    const noPrice = await api('post', '/books').send({ book_id: String(book._id), stock: 1 });
    expect(noPrice.status).toBe(400);
    await createStoreBook({ store: owner.store, book });
    const cleared = await api('patch', `/books/${book._id}`).send({ store_price_cents: null });
    expect(cleared.status).toBe(400);
  });

  it('respeta las unidades reservadas (FR-022)', async () => {
    const book = await createBook();
    await createStoreBook({ store: owner.store, book, stock: 3, reserved_count: 2 });
    const lower = await api('patch', `/books/${book._id}`).send({ stock: 1 });
    expect(lower.body.error.code).toBe('STOCK_BELOW_RESERVED');
    const remove = await api('delete', `/books/${book._id}`);
    expect(remove.body.error.code).toBe('HAS_ACTIVE_RESERVATIONS');
    expect(await StoreBook.countDocuments()).toBe(1);
  });

  it('responde 404 si el libro no existe o no está en el inventario', async () => {
    const missing = '64b000000000000000000000';
    const add = await api('post', '/books').send({
      book_id: missing,
      stock: 1,
      store_price_cents: 1,
    });
    expect(add.status).toBe(404);
    expect((await api('patch', `/books/${missing}`).send({ stock: 1 })).status).toBe(404);
    expect((await api('delete', `/books/${missing}`)).status).toBe(404);
  });
});

describe('librería suspendida', () => {
  it('puede consultar, pero no escribir: 403 STORE_SUSPENDED', async () => {
    const book = await createBook();
    await createStoreBook({ store: owner.store, book });
    await Store.updateOne(
      { _id: owner.store._id },
      { status: 'suspended', suspension_reason: 'Revisión' },
    );
    expect((await api('get')).body).toMatchObject({
      status: 'suspended',
      suspension_reason: 'Revisión',
    });
    expect((await api('get', '/books')).status).toBe(200);
    const writes = [
      api('patch').send({ pickup_window_days: 4 }),
      api('post', '/books').send({ book_id: String(book._id), stock: 1, store_price_cents: 1 }),
      api('patch', `/books/${book._id}`).send({ stock: 9 }),
      api('delete', `/books/${book._id}`),
      request(app).post('/api/books').set('Cookie', cookie).send({ title: 'X' }),
    ];
    for (const res of await Promise.all(writes)) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('STORE_SUSPENDED');
    }
  });
});

describe('libros del catálogo global propuestos por una librería (FR-017)', () => {
  it('POST /books registra created_by_store_id y respeta los duplicados; PATCH es solo del admin', async () => {
    const genre = await createGenre();
    const author = await createAuthor('Juan Rulfo');
    const input = {
      title: 'El llano en llamas',
      author_ids: [String(author._id)],
      genre_id: String(genre._id),
    };
    const created = await request(app).post('/api/books').set('Cookie', cookie).send(input);
    expect(created.status).toBe(201);
    const book = await Book.findById(created.body.id).lean();
    expect(book.created_by_store_id).toEqual(owner.store._id);

    const duplicate = await request(app).post('/api/books').set('Cookie', cookie).send(input);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('POSSIBLE_DUPLICATES');
    const candidates = await request(app)
      .get('/api/books/duplicates')
      .query({ title: 'El llano en llamas' })
      .set('Cookie', cookie);
    expect(candidates.body.candidates).toHaveLength(1);

    const patch = await request(app)
      .patch(`/api/books/${created.body.id}`)
      .set('Cookie', cookie)
      .send({ title: 'Cambio' });
    expect(patch.status).toBe(403);
  });
});
