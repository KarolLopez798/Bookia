// Aislamiento entre librerías (T041, FR-024, SC-004): la tienda sale siempre de la sesión
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { StoreBook } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createBook, createStoreBook, createStoreOwner, loginAs } from '../helpers/factories.js';

const app = createApp();
let a;
let b;
let cookieA;
let onlyInB;
let shared;

beforeAll(async () => {
  await startDb();
  await clearDb();
  a = await createStoreOwner({ store: { name: 'Librería A' } });
  b = await createStoreOwner({ store: { name: 'Librería B' } });
  cookieA = await loginAs(app, a.user);
  onlyInB = await createBook({ title: 'Solo en B' });
  shared = await createBook({ title: 'En las dos' });
  await createStoreBook({ store: b.store, book: onlyInB, stock: 4, store_price_cents: 900 });
  await createStoreBook({ store: b.store, book: shared, stock: 2, store_price_cents: 500 });
  await createStoreBook({ store: a.store, book: shared, stock: 1, store_price_cents: 700 });
});
afterAll(stopDb);

const asA = (method, path) => request(app)[method](`/api/myStore${path}`).set('Cookie', cookieA);

describe('la librería A no puede ver ni tocar el inventario de B', () => {
  it('su listado solo contiene sus ofertas', async () => {
    const res = await asA('get', '/books');
    expect(res.body.items.map((item) => item.title)).toEqual(['En las dos']);
    expect(res.body.items[0]).toMatchObject({ stock: 1, store_price_cents: 700 });
  });

  it('un libro que solo tiene B responde 404 en cualquier ruta', async () => {
    expect((await asA('patch', `/books/${onlyInB._id}`).send({ stock: 0 })).status).toBe(404);
    expect((await asA('delete', `/books/${onlyInB._id}`)).status).toBe(404);
  });

  it('editar un libro compartido solo cambia la oferta de A', async () => {
    await asA('patch', `/books/${shared._id}`).send({ stock: 9, store_price_cents: 1 });
    const offerB = await StoreBook.findOne({ store_id: b.store._id, book_id: shared._id }).lean();
    expect(offerB).toMatchObject({ stock: 2, store_price_cents: 500 });
  });

  it('un store_id en el cuerpo se rechaza por el esquema estricto', async () => {
    const add = await asA('post', '/books').send({
      book_id: String(onlyInB._id),
      stock: 1,
      store_price_cents: 1,
      store_id: String(b.store._id),
    });
    expect(add.status).toBe(400);
    const edit = await asA('patch', '').send({ phone: '776 111', store_id: String(b.store._id) });
    expect(edit.status).toBe(400);
    expect(await StoreBook.countDocuments({ store_id: b.store._id })).toBe(2);
  });

  it('no accede a la administración de tiendas', async () => {
    for (const path of ['/api/stores', `/api/stores/${b.store._id}`]) {
      expect((await request(app).get(path).set('Cookie', cookieA)).status).toBe(403);
    }
  });
});
