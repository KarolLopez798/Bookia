// Inventario de la librería de la sesión: ofertas con stock, precio y ficha local (FR-021, FR-022).
// Toda consulta filtra por req.store._id: un :bookId que no está en esta tienda responde 404,
// aunque el libro exista en otra (FR-024)
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Reservation } from '../models/Reservation.js';
import { StoreBook } from '../models/StoreBook.js';
import { record } from '../services/auditService.js';
import { refreshBookOffers } from '../services/offerStatsService.js';
import { lockActiveOwnStore } from '../services/storeGuardService.js';
import { runInTransaction } from '../services/transaction.js';
import { containsRegExp } from '../utils/escapeRegExp.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { paginate } from '../utils/pagination.js';
import { toStoreBookItem } from '../utils/serializers.js';

const AUTHORS_POPULATE = { path: 'author_ids', select: 'name' };

// B1: cada escritura comprueba y «bloquea» la tienda activa dentro de su transacción
const lockStore = (req, session) => lockActiveOwnStore(req.store._id, req.user._id, session);

async function findOwnOfferOr404(req, session) {
  const offer = await StoreBook.findOne({
    store_id: req.store._id,
    book_id: req.validated.params.bookId,
  }).session(session ?? null);
  if (!offer) throw notFound('El libro no está en tu inventario');
  return offer;
}

const auditOffer = (req, action, offer, before, session) =>
  record(
    {
      userId: req.user._id,
      action,
      entityType: 'store_book',
      entityId: offer._id,
      entityLabel: `${String(offer.book_id)} @ ${req.store.name}`,
      before,
      after: action === 'delete' ? null : offer,
    },
    session,
  );

async function loadItem(offer) {
  const book = await Book.findById(offer.book_id).populate(AUTHORS_POPULATE).lean();
  return toStoreBookItem(offer, book);
}

export async function listMyBooks(req, res) {
  const { q, page, limit } = req.validated.query;
  const offers = await StoreBook.find({ store_id: req.store._id }).lean();
  const byBookId = new Map(offers.map((offer) => [String(offer.book_id), offer]));
  const filter = { _id: mongoose.trusted({ $in: [...byBookId.keys()] }) };
  const term = normalizeSearch(q);
  if (term) {
    const pattern = containsRegExp(term);
    filter.$or = [{ title_search: pattern }, { author_search: pattern }];
  }
  const result = await paginate(Book, filter, {
    sort: { title_search: 1 },
    populate: [AUTHORS_POPULATE],
    page,
    limit,
  });
  res.json({
    ...result,
    items: result.items.map((book) => toStoreBookItem(byBookId.get(String(book._id)), book)),
  });
}

export async function addMyBook(req, res) {
  const { book_id, ...fields } = req.validated.body;
  const offer = await runInTransaction(async (session) => {
    await lockStore(req, session);
    const book = await Book.findById(book_id, { title: 1 }).session(session);
    if (!book) throw notFound('Libro no encontrado');
    const [created] = await StoreBook.create(
      [{ ...fields, store_id: req.store._id, book_id: book._id }],
      { session },
    );
    await refreshBookOffers(book._id, session);
    await auditOffer(req, 'create', created, null, session);
    return created;
  });
  res.status(201).json(await loadItem(offer));
}

export async function updateMyBook(req, res) {
  const changes = req.validated.body;
  const offer = await runInTransaction(async (session) => {
    await lockStore(req, session);
    const current = await findOwnOfferOr404(req, session);
    // FR-022: el stock nunca queda por debajo de las unidades retenidas por reservas aceptadas
    if (changes.stock !== undefined && changes.stock < current.reserved_count) {
      throw new HttpError(
        409,
        'STOCK_BELOW_RESERVED',
        `Hay ${current.reserved_count} unidades reservadas`,
      );
    }
    const before = current.toObject();
    // Actualización condicional: una reserva aceptada a la vez no puede dejar el stock por debajo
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
    await auditOffer(req, 'update', updated, before, session);
    return updated;
  });
  res.json(await loadItem(offer));
}

export async function removeMyBook(req, res) {
  await runInTransaction(async (session) => {
    await lockStore(req, session);
    const current = await findOwnOfferOr404(req, session);
    if (current.reserved_count > 0) {
      throw new HttpError(
        409,
        'HAS_ACTIVE_RESERVATIONS',
        `No se puede retirar: hay ${current.reserved_count} unidades reservadas`,
      );
    }
    // FR-022: tampoco con reservas pendientes de este libro en esta tienda
    const active = await Reservation.countDocuments({
      store_id: req.store._id,
      book_id: current.book_id,
      is_active: true,
    }).session(session);
    if (active > 0) {
      throw new HttpError(
        409,
        'HAS_ACTIVE_RESERVATIONS',
        `No se puede retirar: hay ${active} ${active === 1 ? 'reserva activa' : 'reservas activas'}`,
      );
    }
    await current.deleteOne({ session });
    await refreshBookOffers(current.book_id, session);
    await auditOffer(req, 'delete', current, current, session);
  });
  res.status(204).end();
}
