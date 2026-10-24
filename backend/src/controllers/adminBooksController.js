// Alta y gestión de libros del catálogo global, auditadas en la misma transacción (US2 y US8).
// El alta comprueba antes los posibles duplicados (FR-016).
import mongoose from 'mongoose';
import { Author } from '../models/Author.js';
import { Book } from '../models/Book.js';
import { Favorite } from '../models/Favorite.js';
import { Reservation } from '../models/Reservation.js';
import { Review } from '../models/Review.js';
import { StoreBook } from '../models/StoreBook.js';
import { record } from '../services/auditService.js';
import { resolveBookRefs } from '../services/bookRefsService.js';
import { deleteBookCascade } from '../services/cascadeService.js';
import { findDuplicates } from '../services/duplicateService.js';
import { needsReview, requestPriceReview } from '../services/priceReviewService.js';
import { lockActiveOwnStore } from '../services/storeGuardService.js';
import { runInTransaction } from '../services/transaction.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { BOOK_POPULATE, toBookSummary } from '../utils/serializers.js';
import { loadBookDetail } from './booksController.js';

/** Candidatos con el formato del contrato: [{match, book: BookSummary}]. */
async function serializeCandidates(candidates) {
  const books = await Book.populate(
    candidates.map(({ book }) => book),
    BOOK_POPULATE,
  );
  return candidates.map(({ match }, index) => ({ match, book: toBookSummary(books[index]) }));
}

async function authorNamesOf(authorIds) {
  const authors = await Author.find(
    { _id: mongoose.trusted({ $in: authorIds ?? [] }) },
    { name: 1 },
  ).lean();
  return authors.map((author) => author.name);
}

/** Lanza 409 si el alta duplicaría un libro: por ISBN siempre, por título sin confirmación. */
async function assertNotDuplicate({ isbn, title, author_ids, confirm_distinct }) {
  if (isbn) {
    const [byIsbn] = await findDuplicates({ isbn });
    if (byIsbn) {
      throw new HttpError(409, 'ISBN_TAKEN', 'Ya existe un libro con ese ISBN', {
        existing_book_id: String(byIsbn.book._id),
      });
    }
    return;
  }
  if (confirm_distinct) return;
  const candidates = await findDuplicates({ title, authorNames: await authorNamesOf(author_ids) });
  if (candidates.length > 0) {
    throw new HttpError(
      409,
      'POSSIBLE_DUPLICATES',
      'Hay libros parecidos en el catálogo: elige uno o confirma que es un libro distinto',
      { candidates: await serializeCandidates(candidates) },
    );
  }
}

export async function getDuplicates(req, res) {
  const { isbn, title, author_names } = req.validated.query;
  const candidates = await findDuplicates({ isbn, title, authorNames: author_names });
  res.json({ candidates: await serializeCandidates(candidates) });
}

export async function createBook(req, res) {
  const { confirm_distinct, ...input } = req.validated.body;
  await assertNotDuplicate({ ...input, confirm_distinct });
  // T111: el precio de referencia alto que propone una librería se publica tras la revisión
  const pendingPrice =
    req.store && input.price_cents != null && needsReview(input.price_cents)
      ? input.price_cents
      : null;
  if (pendingPrice !== null) delete input.price_cents;
  const book = await runInTransaction(async (session) => {
    // T107: una librería solo da de alta libros si su tienda sigue activa al confirmar
    // (amplía la corrección B1 de la revisión de seguridad de M3)
    if (req.store) await lockActiveOwnStore(req.store._id, req.user._id, session);
    const { authorSearch } = await resolveBookRefs(input, session);
    const [created] = await Book.create(
      [{ ...input, author_search: authorSearch, created_by_store_id: req.store?._id ?? null }],
      { session },
    );
    await record(
      {
        userId: req.user._id,
        action: 'create',
        entityType: 'book',
        entityId: created._id,
        entityLabel: created.title,
        after: created,
      },
      session,
    );
    if (pendingPrice !== null) {
      await requestPriceReview(
        {
          kind: 'reference',
          storeId: req.store._id,
          bookId: created._id,
          price: pendingPrice,
          userId: req.user._id,
        },
        session,
      );
    }
    return created;
  });
  res.status(201).json({ ...(await loadBookDetail(book._id)), pending_price_cents: pendingPrice });
}

export async function updateBook(req, res) {
  const { id } = req.validated.params;
  const changes = req.validated.body;
  await runInTransaction(async (session) => {
    const book = await Book.findById(id).session(session);
    if (!book) throw notFound('Libro no encontrado');
    const before = book.toObject();
    const { authorSearch } = await resolveBookRefs(changes, session);
    // null quita los campos opcionales; en el ISBN el setter lo convierte en undefined ($unset)
    book.set(changes);
    if (authorSearch !== undefined) book.author_search = authorSearch;
    await book.save({ session });
    await record(
      {
        userId: req.user._id,
        action: 'update',
        entityType: 'book',
        entityId: book._id,
        entityLabel: book.title,
        before,
        after: book,
      },
      session,
    );
  });
  res.json(await loadBookDetail(id));
}

export async function getBookDeletionImpact(req, res) {
  const { id } = req.validated.params;
  if (!(await Book.exists({ _id: id }))) throw notFound('Libro no encontrado');
  const [stores, activeReservations, favorites, reviews] = await Promise.all([
    StoreBook.countDocuments({ book_id: id }),
    Reservation.countDocuments({ book_id: id, is_active: true }),
    Favorite.countDocuments({ book_id: id }),
    // Las reseñas borradas por su autor ya no existen para nadie (FR-044)
    Review.countDocuments({ book_id: id, status: mongoose.trusted({ $ne: 'deleted' }) }),
  ]);
  res.json({ stores, active_reservations: activeReservations, favorites, reviews });
}

export async function deleteBook(req, res) {
  const { id } = req.validated.params;
  await runInTransaction((session) => deleteBookCascade(id, req.user._id, session));
  res.status(204).end();
}
