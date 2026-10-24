// Resúmenes de ofertas de cada libro para los filtros de precio y disponibilidad (research V2-R6).
// Siempre se llaman dentro de la transacción que cambia ofertas, tiendas o reservas.
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Store } from '../models/Store.js';
import { StoreBook, availableOf, listedOfferFilter } from '../models/StoreBook.js';

/** Calcula los resúmenes a partir de las ofertas de las librerías activas. */
export function summarizeOffers(offers) {
  const prices = [...new Set(offers.map((offer) => offer.store_price_cents))].sort((a, b) => a - b);
  return {
    offer_prices: prices,
    available_offers: offers.filter((offer) => availableOf(offer) > 0).length,
    min_price_cents: prices.length > 0 ? prices[0] : null,
  };
}

/**
 * Recalcula offer_prices, available_offers y min_price_cents de un libro. Una oferta sin publicar
 * (T111) no cuenta; una con una subida pendiente cuenta con su precio publicado.
 */
export async function refreshBookOffers(bookId, session) {
  const offers = await StoreBook.find({ book_id: bookId, ...listedOfferFilter() })
    .session(session ?? null)
    .lean();
  const activeStoreIds = offers.length
    ? await Store.find(
        { _id: mongoose.trusted({ $in: offers.map((offer) => offer.store_id) }), status: 'active' },
        { _id: 1 },
      )
        .session(session ?? null)
        .lean()
    : [];
  const active = new Set(activeStoreIds.map((store) => String(store._id)));
  const summary = summarizeOffers(offers.filter((offer) => active.has(String(offer.store_id))));
  await Book.updateOne({ _id: bookId }, { $set: summary }, { session });
  return summary;
}

/** Recalcula los libros de una tienda (al suspenderla, reactivarla o retirarla). */
export async function refreshStoreOffers(storeId, session) {
  const bookIds = await StoreBook.distinct('book_id', { store_id: storeId }).session(
    session ?? null,
  );
  for (const bookId of bookIds) await refreshBookOffers(bookId, session);
  return bookIds.length;
}
