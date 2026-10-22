// Inventario de un establecimiento: asociar libros con stock y precio propio (FR-019, FR-020)
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Store } from '../models/Store.js';
import { StoreBook } from '../models/StoreBook.js';
import { record } from '../services/auditService.js';
import { refreshBookOffers } from '../services/offerStatsService.js';
import { runInTransaction } from '../services/transaction.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';
import { toStoreBookItem } from '../utils/serializers.js';

const AUTHORS_POPULATE = { path: 'author_ids', select: 'name' };

async function findStoreOr404(storeId, session) {
  const store = await Store.findById(storeId).session(session ?? null);
  if (!store) throw notFound('Establecimiento no encontrado');
  return store;
}

async function findStoreBookOr404(storeId, bookId, session) {
  const storeBook = await StoreBook.findOne({ store_id: storeId, book_id: bookId }).session(
    session,
  );
  if (!storeBook) throw notFound('El libro no está asociado a ese establecimiento');
  return storeBook;
}

const auditStoreBook = (req, action, storeBook, label, before, session) =>
  record(
    {
      userId: req.user._id,
      action,
      entityType: 'store_book',
      entityId: storeBook._id,
      entityLabel: label,
      before,
      after: action === 'delete' ? null : storeBook,
    },
    session,
  );

async function loadItem(storeBook) {
  const book = await Book.findById(storeBook.book_id).populate(AUTHORS_POPULATE).lean();
  return toStoreBookItem(storeBook, book);
}

export async function listStoreBooks(req, res) {
  const { id } = req.validated.params;
  const { page, limit } = req.validated.query;
  await findStoreOr404(id);
  const storeBooks = await StoreBook.find({ store_id: id }).lean();
  const byBookId = new Map(storeBooks.map((storeBook) => [String(storeBook.book_id), storeBook]));
  const result = await paginate(
    Book,
    { _id: mongoose.trusted({ $in: [...byBookId.keys()] }) },
    { sort: { title_search: 1 }, populate: [AUTHORS_POPULATE], page, limit },
  );
  res.json({
    ...result,
    items: result.items.map((book) => toStoreBookItem(byBookId.get(String(book._id)), book)),
  });
}

export async function addStoreBook(req, res) {
  const { id } = req.validated.params;
  const { book_id, stock, store_price_cents } = req.validated.body;
  const storeBook = await runInTransaction(async (session) => {
    const store = await findStoreOr404(id, session);
    const book = await Book.findById(book_id, { title: 1 }).session(session);
    if (!book) throw notFound('Libro no encontrado');
    const [created] = await StoreBook.create(
      [{ store_id: store._id, book_id: book._id, stock, store_price_cents }],
      { session },
    );
    await refreshBookOffers(book._id, session);
    await auditStoreBook(req, 'create', created, `${book.title} @ ${store.name}`, null, session);
    return created;
  });
  res.status(201).json(await loadItem(storeBook));
}

export async function updateStoreBook(req, res) {
  const { id, bookId } = req.validated.params;
  const changes = req.validated.body;
  const storeBook = await runInTransaction(async (session) => {
    const current = await findStoreBookOr404(id, bookId, session);
    // FR-020a: el stock nunca puede quedar por debajo de las unidades reservadas
    if (changes.stock !== undefined && changes.stock < current.reserved_count) {
      throw new HttpError(
        409,
        'STOCK_BELOW_RESERVED',
        `Hay ${current.reserved_count} unidades reservadas`,
      );
    }
    const before = current.toObject();
    // Actualización condicional: si una reserva retiene unidades a la vez, el stock nunca queda
    // por debajo de reserved_count (deuda 2 de la auditoría de V1)
    const filter = { _id: current._id };
    if (changes.stock !== undefined) {
      filter.reserved_count = mongoose.trusted({ $lte: changes.stock });
    }
    const updated = await StoreBook.findOneAndUpdate(
      filter,
      { $set: changes },
      { new: true, runValidators: true, session },
    );
    if (!updated) {
      throw new HttpError(
        409,
        'STOCK_BELOW_RESERVED',
        'Hay unidades reservadas por encima de ese stock',
      );
    }
    await refreshBookOffers(updated.book_id, session);
    await auditStoreBook(req, 'update', updated, String(updated.book_id), before, session);
    return updated;
  });
  res.json(await loadItem(storeBook));
}

export async function removeStoreBook(req, res) {
  const { id, bookId } = req.validated.params;
  await runInTransaction(async (session) => {
    const current = await findStoreBookOr404(id, bookId, session);
    if (current.reserved_count > 0) {
      throw new HttpError(
        409,
        'HAS_ACTIVE_RESERVATIONS',
        `No se puede desasociar: hay ${current.reserved_count} unidades reservadas`,
      );
    }
    await current.deleteOne({ session });
    await refreshBookOffers(current.book_id, session);
    await auditStoreBook(req, 'delete', current, String(current.book_id), current, session);
  });
  res.status(204).end();
}
