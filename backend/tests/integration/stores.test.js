// Puntos de venta e inventario: CRUD, asociaciones, reglas de stock, auditoría y cascada
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Book, StoreBook } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createStore,
  createStoreBook,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let cookie;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createAdmin());
});
afterAll(stopDb);

const api = (method, path) => request(app)[method](`/api/stores${path}`).set('Cookie', cookie);

const huauchinango = {
  name: 'Librería de prueba',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00',
  phone: '+52 (776) 000-0000',
};

describe('CRUD de /api/stores', () => {
  it('crea, consulta, lista, edita y borra con auditoría', async () => {
    const created = await api('post', '').send(huauchinango);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), ...huauchinango });
    await createStore({ name: 'Anterior alfabéticamente' });

    const list = await api('get', '?limit=1');
    expect(list.body).toMatchObject({ total: 2, total_pages: 2 });
    expect(list.body.items[0].name).toBe('Anterior alfabéticamente');

    expect((await api('get', `/${created.body.id}`)).body.name).toBe(huauchinango.name);
    const edited = await api('patch', `/${created.body.id}`).send({ opening_hours: 'L–S 8–20' });
    expect(edited.body.opening_hours).toBe('L–S 8–20');

    expect((await api('delete', `/${created.body.id}`)).status).toBe(204);
    expect((await api('get', `/${created.body.id}`)).status).toBe(404);
    const actions = await AuditLog.find({ entity_type: 'store' }).sort({ created_at: 1 }).lean();
    expect(actions.map((entry) => entry.action)).toEqual(['create', 'update', 'delete']);
  });

  it('phone: null quita el teléfono y uno inválido sigue rechazándose', async () => {
    const created = await api('post', '').send(huauchinango);
    const cleared = await api('patch', `/${created.body.id}`).send({ phone: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.phone).toBeNull();
    expect((await api('get', `/${created.body.id}`)).body.phone).toBeNull();
    const invalid = await api('patch', `/${created.body.id}`).send({ phone: 'llámame' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details[0].field).toBe('phone');
  });

  it('valida obligatorios y teléfono', async () => {
    const res = await api('post', '').send({ name: 'Sin datos', phone: 'llámame' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((detail) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['address', 'opening_hours', 'phone']));
  });

  it('al borrar una tienda borra sus asociaciones pero no los libros', async () => {
    const store = await createStore();
    const book = await createBook();
    await createStoreBook({ store, book });
    const impact = await api('get', `/${store._id}/deletionImpact`);
    expect(impact.body).toEqual({ books: 1, active_reservations: 0 });
    await api('delete', `/${store._id}`);
    expect(await StoreBook.countDocuments()).toBe(0);
    expect(await Book.countDocuments()).toBe(1);
  });
});

describe('inventario /api/stores/:id/books', () => {
  it('asocia un libro con precio propio y el detalle público lo refleja', async () => {
    const store = await createStore();
    const book = await createBook({ price_cents: 20000 });
    const res = await api('post', `/${store._id}/books`).send({
      book_id: String(book._id),
      stock: 5,
      store_price_cents: 18500,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ stock: 5, available: 5, effective_price_cents: 18500 });

    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.stores[0]).toMatchObject({ price_cents: 18500, available: 5 });

    const repeated = await api('post', `/${store._id}/books`).send({
      book_id: String(book._id),
      stock: 1,
      store_price_cents: 18500,
    });
    expect(repeated.status).toBe(409);
    expect(repeated.body.error.code).toBe('ALREADY_ASSOCIATED');

    // V2: el precio de la librería es obligatorio (FR-021); ya no se puede quitar
    const cleared = await api('patch', `/${store._id}/books/${book._id}`).send({
      store_price_cents: null,
    });
    expect(cleared.status).toBe(400);
    const repriced = await api('patch', `/${store._id}/books/${book._id}`).send({
      store_price_cents: 19000,
    });
    expect(repriced.body).toMatchObject({ store_price_cents: 19000, effective_price_cents: 19000 });

    const list = await api('get', `/${store._id}/books`);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].title).toBe(book.title);

    expect((await api('delete', `/${store._id}/books/${book._id}`)).status).toBe(204);
    const audited = await AuditLog.find({ entity_type: 'store_book' })
      .sort({ created_at: 1 })
      .lean();
    expect(audited.map((entry) => entry.action)).toEqual(['create', 'update', 'delete']);
  });

  it('respeta las unidades reservadas', async () => {
    const store = await createStore();
    const book = await createBook();
    await createStoreBook({ store, book, stock: 3, reserved_count: 2 });
    const lower = await api('patch', `/${store._id}/books/${book._id}`).send({ stock: 1 });
    expect(lower.status).toBe(409);
    expect(lower.body.error.code).toBe('STOCK_BELOW_RESERVED');
    const remove = await api('delete', `/${store._id}/books/${book._id}`);
    expect(remove.status).toBe(409);
    expect(remove.body.error.code).toBe('HAS_ACTIVE_RESERVATIONS');
  });

  it('responde 404 si la tienda, el libro o la asociación no existen', async () => {
    const store = await createStore();
    const missing = '64b000000000000000000000';
    expect((await api('get', `/${missing}/books`)).status).toBe(404);
    expect(
      (
        await api('post', `/${store._id}/books`).send({
          book_id: missing,
          stock: 1,
          store_price_cents: 100,
        })
      ).status,
    ).toBe(404);
    const withoutPrice = await api('post', `/${store._id}/books`).send({
      book_id: missing,
      stock: 1,
    });
    expect(withoutPrice.status).toBe(400);
    expect((await api('patch', `/${store._id}/books/${missing}`).send({ stock: 1 })).status).toBe(
      404,
    );
  });
});
