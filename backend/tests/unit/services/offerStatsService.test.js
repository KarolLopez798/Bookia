// Resúmenes de ofertas por libro (research V2-R6; T023)
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Book } from '../../../src/models/index.js';
import {
  refreshBookOffers,
  refreshStoreOffers,
  summarizeOffers,
} from '../../../src/services/offerStatsService.js';
import { clearDb, startDb, stopDb } from '../../helpers/db.js';
import { createBook, createStore, createStoreBook } from '../../helpers/factories.js';

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

const offer = (price, stock, reserved = 0) => ({
  store_price_cents: price,
  stock,
  reserved_count: reserved,
});

describe('summarizeOffers', () => {
  it('ordena los precios sin repetir y cuenta las ofertas con unidades disponibles', () => {
    expect(summarizeOffers([offer(300, 2), offer(100, 0), offer(300, 1, 1)])).toEqual({
      offer_prices: [100, 300],
      available_offers: 1,
      min_price_cents: 100,
    });
  });

  it('sin ofertas no hay precio mínimo', () => {
    expect(summarizeOffers([])).toEqual({
      offer_prices: [],
      available_offers: 0,
      min_price_cents: null,
    });
  });
});

describe('refreshBookOffers', () => {
  it('solo tiene en cuenta las librerías activas', async () => {
    const book = await createBook();
    const active = await createStore();
    const suspended = await createStore({ status: 'suspended' });
    await createStoreBook({ store: active, book, stock: 2, store_price_cents: 25000 });
    await createStoreBook({ store: suspended, book, stock: 5, store_price_cents: 9000 });

    const summary = await refreshBookOffers(book._id);
    expect(summary).toEqual({ offer_prices: [25000], available_offers: 1, min_price_cents: 25000 });
    const stored = await Book.findById(book._id).lean();
    expect(stored).toMatchObject(summary);
  });

  it('un libro sin ofertas queda sin precio y sin disponibilidad', async () => {
    const book = await createBook();
    await Book.updateOne({ _id: book._id }, { available_offers: 3, min_price_cents: 1 });
    await refreshBookOffers(book._id);
    expect(await Book.findById(book._id).lean()).toMatchObject({
      offer_prices: [],
      available_offers: 0,
      min_price_cents: null,
    });
  });
});

describe('refreshStoreOffers', () => {
  it('recalcula todos los libros de la tienda', async () => {
    const store = await createStore();
    const [first, second] = [await createBook(), await createBook()];
    await createStoreBook({ store, book: first, stock: 1 });
    await createStoreBook({ store, book: second, stock: 0 });
    expect(await refreshStoreOffers(store._id)).toBe(2);
    expect((await Book.findById(first._id).lean()).available_offers).toBe(1);
    expect((await Book.findById(second._id).lean()).available_offers).toBe(0);
  });
});
