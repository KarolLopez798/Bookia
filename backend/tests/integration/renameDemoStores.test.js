// Paso de las librerías ficticias a nombres reales en una base ya sembrada (V3)
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { AuditLog, Store, StoreBook } from '../../src/models/index.js';
import { DEMO_STORES } from '../../src/scripts/demoData.js';
import { renameDemoStores } from '../../src/scripts/renameDemoStores.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createBook, createStoreOwner } from '../helpers/factories.js';

let store;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  ({ store } = await createStoreOwner({ store: { name: 'Librería Demo Centro' } }));
  await StoreBook.create({
    store_id: store._id,
    book_id: (await createBook())._id,
    stock: 3,
    store_price_cents: 10000,
  });
});
afterAll(stopDb);

it('simula sin escribir, cambia los datos sin perder nada más y repetirla no hace nada', async () => {
  const expected = [['Librería Demo Centro', 'Librería Diamante']];
  expect(await renameDemoStores()).toEqual(expected);
  expect((await Store.findById(store._id)).name).toBe('Librería Demo Centro');

  expect(await renameDemoStores({ apply: true })).toEqual(expected);
  const renamed = await Store.findById(store._id);
  expect(renamed).toMatchObject(DEMO_STORES[0]);
  expect(renamed.owner_user_id).toEqual(store.owner_user_id);
  expect(await StoreBook.countDocuments({ store_id: store._id, stock: 3 })).toBe(1);
  expect(await AuditLog.countDocuments({ entity_type: 'store', action: 'update' })).toBe(1);
  expect(await renameDemoStores({ apply: true })).toEqual([]);
});

it('se detiene si la librería real ya existe, para no duplicarla', async () => {
  await createStoreOwner({ store: { name: 'Librería Diamante' } });
  await expect(renameDemoStores({ apply: true })).rejects.toThrow(/ya existe/);
  expect((await Store.findById(store._id)).name).toBe('Librería Demo Centro');
});
