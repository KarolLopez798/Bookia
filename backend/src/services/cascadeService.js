// Bajas en cascada de libros y establecimientos, auditadas en la misma transacción (research R10)
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Favorite } from '../models/Favorite.js';
import { PriceReview } from '../models/PriceReview.js';
import { Review } from '../models/Review.js';
import { ReviewReport } from '../models/ReviewReport.js';
import { Store } from '../models/Store.js';
import { StoreBook } from '../models/StoreBook.js';
import { notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { refreshBookOffers } from './offerStatsService.js';
import { closeActiveFor } from './reservationService.js';
import { releaseStoreOwner } from './storeLifecycleService.js';

async function deleteStoreBooks(filter, actorId, labelOf, session) {
  const storeBooks = await StoreBook.find(filter).session(session);
  for (const storeBook of storeBooks) {
    await record(
      {
        userId: actorId,
        action: 'delete',
        entityType: 'store_book',
        entityId: storeBook._id,
        entityLabel: labelOf(storeBook),
        before: storeBook,
      },
      session,
    );
  }
  await StoreBook.deleteMany(filter, { session });
  return storeBooks.length;
}

/** Devuelve el libro borrado: quien llama borra su portada subida al confirmar la transacción. */
export async function deleteBookCascade(bookId, actorId, session) {
  const book = await Book.findById(bookId).session(session);
  if (!book) throw notFound('Libro no encontrado');

  // M4: sus reservas activas se cancelan con aviso y liberan lo retenido (research V2-R15)
  await closeActiveFor({ book_id: book._id }, 'book_removed', actorId, session);
  // Punto de extensión (US5 y US6): cancelar reservas activas y borrar favoritos del libro
  await deleteStoreBooks({ book_id: book._id }, actorId, () => book.title, session);
  // M5: favoritos, reseñas y sus reportes (research V2-R15); T111: sus revisiones de precio
  await deleteBookCommunity(book._id, session);
  await PriceReview.deleteMany({ book_id: book._id }, { session });
  await book.deleteOne({ session });
  await record(
    {
      userId: actorId,
      action: 'delete',
      entityType: 'book',
      entityId: book._id,
      entityLabel: book.title,
      before: book,
    },
    session,
  );
  return book;
}

export async function deleteStoreCascade(storeId, actorId, session) {
  const store = await Store.findById(storeId).session(session);
  if (!store) throw notFound('Establecimiento no encontrado');

  // Sus reservas activas se cancelan con aviso; el historial se conserva (research V2-R15)
  await closeActiveFor({ store_id: store._id }, 'store_removed', actorId, session);
  const bookIds = await StoreBook.distinct('book_id', { store_id: store._id }).session(session);
  await deleteStoreBooks({ store_id: store._id }, actorId, () => store.name, session);
  await PriceReview.deleteMany({ store_id: store._id }, { session });
  await store.deleteOne({ session });
  // El propietario vuelve a ser lector y puede solicitar otra librería (decisión de M3)
  await releaseStoreOwner(store, actorId, session);
  // Los libros pierden esta oferta: se recalculan sus resúmenes (research V2-R6)
  for (const bookId of bookIds) await refreshBookOffers(bookId, session);
  await record(
    {
      userId: actorId,
      action: 'delete',
      entityType: 'store',
      entityId: store._id,
      entityLabel: store.name,
      before: store,
    },
    session,
  );
}

/** Borra los favoritos, las reseñas y los reportes de esas reseñas de un libro que se retira. */
async function deleteBookCommunity(bookId, session) {
  const reviewIds = await Review.distinct('_id', { book_id: bookId }).session(session);
  if (reviewIds.length > 0) {
    await ReviewReport.deleteMany({ review_id: mongoose.trusted({ $in: reviewIds }) }, { session });
  }
  await Review.deleteMany({ book_id: bookId }, { session });
  await Favorite.deleteMany({ book_id: bookId }, { session });
}
