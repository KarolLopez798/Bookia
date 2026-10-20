// Gestión de libros por el administrador, auditada en la misma transacción (historia 2)
import { Book } from '../models/Book.js';
import { StoreBook } from '../models/StoreBook.js';
import { record } from '../services/auditService.js';
import { resolveBookRefs } from '../services/bookRefsService.js';
import { deleteBookCascade } from '../services/cascadeService.js';
import { runInTransaction } from '../services/transaction.js';
import { notFound } from '../utils/httpError.js';
import { loadBookDetail } from './booksController.js';

export async function createBook(req, res) {
  const input = req.validated.body;
  const book = await runInTransaction(async (session) => {
    const { authorSearch } = await resolveBookRefs(input, session);
    const [created] = await Book.create([{ ...input, author_search: authorSearch }], { session });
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
    return created;
  });
  res.status(201).json(await loadBookDetail(book._id));
}

export async function updateBook(req, res) {
  const { id } = req.validated.params;
  const changes = req.validated.body;
  await runInTransaction(async (session) => {
    const book = await Book.findById(id).session(session);
    if (!book) throw notFound('Libro no encontrado');
    const before = book.toObject();
    const { authorSearch } = await resolveBookRefs(changes, session);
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
  const stores = await StoreBook.countDocuments({ book_id: id });
  // Reservas y favoritos llegan con las historias 5 y 6
  res.json({ stores, active_reservations: 0, favorites: 0 });
}

export async function deleteBook(req, res) {
  const { id } = req.validated.params;
  await runInTransaction((session) => deleteBookCascade(id, req.user._id, session));
  res.status(204).end();
}
