// Retira los datos de demostración y todo lo relacionado (V3, FR-034; research V3-R10): los libros
// ficticios con su autor y las cuentas *.demo@bookia.test. Los libros y las librerías reales se
// conservan; con --with-stores retira también las 4 librerías de seed:demo y su inventario de ejemplo. Cada baja queda en el registro de acciones como
// obra del sistema. Por defecto solo simula.
// Uso: npm run demo:purge [-- --apply] [--with-stores]. Con autorización expresa y tras una copia.
import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import {
  AccountToken,
  Author,
  Book,
  Favorite,
  Notification,
  OutboundMessage,
  PushSubscription,
  Reservation,
  Review,
  ReviewReport,
  Store,
  StoreApplication,
  StoreBook,
  User,
} from '../models/index.js';
import { record } from '../services/auditService.js';
import { deleteBookCascade, deleteStoreCascade } from '../services/cascadeService.js';
import { deleteCover } from '../services/coverStorage.js';
import { removeFavorite } from '../services/favoriteService.js';
import { refreshBookOffers } from '../services/offerStatsService.js';
import { recomputeBookRating } from '../services/ratingService.js';
import { closeActiveFor } from '../services/reservationService.js';
import { runInTransaction } from '../services/transaction.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';
import { DEMO_BOOKS_WITHOUT_ISBN, DEMO_LOCAL_AUTHOR, DEMO_STORES } from './demoData.js';
import { OLD_NAMES } from './renameDemoStores.js';

// Ofertas por transacción: en Atlas, una librería entera superaría el minuto que dura como máximo
const OFFER_BATCH = 20;

// Los nombres actuales y los ficticios de las bases sembradas antes de stores:rename
const STORE_NAMES = [...DEMO_STORES.map(({ name }) => name), ...OLD_NAMES];

const anyOf = (values) => mongoose.trusted({ $in: values });
const idsOf = (docs) => docs.map(({ _id }) => _id);

/** Lo que es de demostración por su origen (demoData.js y demoAccounts.js). */
async function findTargets({ withStores = false }) {
  const author = await Author.findOne({ name: DEMO_LOCAL_AUTHOR }).lean();
  return {
    author,
    books: author
      ? await Book.find({
          title: anyOf(DEMO_BOOKS_WITHOUT_ISBN.map(({ title }) => title)),
          author_ids: author._id,
        }).lean()
      : [],
    stores: withStores ? await Store.find({ name: anyOf(STORE_NAMES) }).lean() : [],
    users: await User.find({ email: /\.demo@bookia\.test$/ }).lean(),
  };
}

/** Qué se retiraría y cómo quedaría el catálogo, sin escribir nada. */
export async function planPurge(options = {}) {
  const { author, books, stores, users } = await findTargets(options);
  const ofUsers = { user_id: anyOf(idsOf(users)) };
  const ofStores = { store_id: anyOf(idsOf(stores)) };
  const withoutStores = { store_id: mongoose.trusted({ $nin: idsOf(stores) }) };
  return {
    libros: books.map(({ title }) => title),
    autor: author?.name ?? null,
    librerias: stores.map(({ name }) => name),
    cuentas: users.map(({ email }) => email),
    ofertas_de_esas_librerias: await StoreBook.countDocuments(ofStores),
    reservas: await Reservation.countDocuments({ $or: [ofUsers, ofStores] }),
    resenas: await Review.countDocuments(ofUsers),
    favoritos: await Favorite.countDocuments(ofUsers),
    queda: {
      libros: (await Book.countDocuments()) - books.length,
      librerias: (await Store.countDocuments()) - stores.length,
      ofertas: await StoreBook.countDocuments(withoutStores),
    },
  };
}

/** Vacía el inventario por lotes y después retira la librería con la baja de siempre. */
async function purgeStore(store) {
  await runInTransaction((session) =>
    closeActiveFor({ store_id: store._id }, 'store_removed', null, session),
  );
  for (;;) {
    const removed = await runInTransaction(async (session) => {
      const offers = await StoreBook.find({ store_id: store._id })
        .limit(OFFER_BATCH)
        .session(session);
      for (const offer of offers) {
        await offer.deleteOne({ session });
        await refreshBookOffers(offer.book_id, session);
        await record(
          {
            userId: null,
            action: 'delete',
            entityType: 'store_book',
            entityId: offer._id,
            entityLabel: store.name,
            before: offer,
          },
          session,
        );
      }
      return offers.length;
    });
    if (removed === 0) break;
  }
  await runInTransaction(async (session) => {
    await deleteStoreCascade(store._id, null, session);
    await Reservation.deleteMany({ store_id: store._id }, { session });
  });
}

async function purgeUser(userId) {
  await runInTransaction(async (session) => {
    const user = await User.findById(userId).session(session);
    const own = { user_id: user._id };
    if (
      user.role === 'admin' &&
      !(await User.exists({
        role: 'admin',
        status: 'active',
        _id: mongoose.trusted({ $ne: user._id }),
      }).session(session))
    ) {
      throw new Error(`${user.email} es el único administrador activo: nombra a otro antes`);
    }
    await closeActiveFor(own, 'account_deactivated', null, session);
    for (const bookId of await Favorite.distinct('book_id', own).session(session)) {
      await removeFavorite(user._id, bookId, session);
    }
    const reviews = await Review.find(own, { book_id: 1 }).session(session).lean();
    await ReviewReport.deleteMany({ review_id: anyOf(idsOf(reviews)) }, { session });
    await ReviewReport.deleteMany({ reporter_id: user._id }, { session });
    await Review.deleteMany(own, { session });
    for (const bookId of new Set(reviews.map((review) => String(review.book_id)))) {
      await recomputeBookRating(bookId, session);
    }
    for (const model of [
      Reservation,
      StoreApplication,
      Notification,
      OutboundMessage,
      PushSubscription,
      AccountToken,
    ]) {
      await model.deleteMany(own, { session });
    }
    // Si su librería se conserva, queda sin propietario
    await Store.updateMany(
      { owner_user_id: user._id },
      { $set: { owner_user_id: null } },
      { session },
    );
    await user.deleteOne({ session });
    await record(
      {
        userId: null,
        action: 'delete',
        entityType: 'user',
        entityId: user._id,
        entityLabel: user.email,
        before: user,
      },
      session,
    );
  });
}

/** Retira los datos de demostración. Repetirla continúa donde se quedó, sin efectos dobles. */
export async function applyPurge(options = {}) {
  const { author, books, stores, users } = await findTargets(options);
  for (const book of books) {
    await runInTransaction(async (session) => {
      await deleteBookCascade(book._id, null, session);
      await Reservation.deleteMany({ book_id: book._id }, { session });
    });
    await deleteCover(book.cover_file_id);
  }
  if (author && !(await Book.exists({ author_ids: author._id }))) {
    await runInTransaction(async (session) => {
      await Author.deleteOne({ _id: author._id }, { session });
      await record(
        {
          userId: null,
          action: 'delete',
          entityType: 'author',
          entityId: author._id,
          entityLabel: author.name,
          before: author,
        },
        session,
      );
    });
  }
  for (const store of stores) await purgeStore(store);
  for (const user of users) await purgeUser(user._id);
  return { libros: books.length, librerias: stores.length, cuentas: users.length };
}

async function main() {
  const apply = process.argv.includes('--apply');
  const withStores = process.argv.includes('--with-stores');
  if (ENV.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('demo:purge no se ejecuta con NODE_ENV=production sin --force');
  }
  await connectDb(undefined, { autoSync: false });
  console.info(`Conectado a ${describeConnection()} · modo: ${apply ? 'apply' : 'simulación'}`);
  console.info(JSON.stringify(await planPurge({ withStores }), null, 2));
  if (apply) console.info('Retirado:', JSON.stringify(await applyPurge({ withStores })));
  else console.info('Simulación: no se ha escrito nada. Usa --apply para retirarlos.');
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`demo:purge ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
