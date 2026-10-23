// Administración de librerías (FR-025; suspender y activar llegan en M4)
import mongoose from 'mongoose';
import { Store } from '../models/Store.js';
import { StoreBook } from '../models/StoreBook.js';
import { deleteStoreCascade } from '../services/cascadeService.js';
import { assignOwner as assignStoreOwner } from '../services/storeLifecycleService.js';
import { runInTransaction } from '../services/transaction.js';
import { notFound } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';
import { toAdminStore } from '../utils/serializers.js';

const STORE_NOT_FOUND = 'Establecimiento no encontrado';
const OWNER_POPULATE = { path: 'owner_user_id', select: 'name email' };

/** Número de libros en el inventario de cada tienda indicada. */
async function countBooks(storeIds) {
  if (storeIds.length === 0) return new Map();
  const rows = await StoreBook.aggregate([
    { $match: { store_id: { $in: storeIds } } },
    { $group: { _id: '$store_id', books: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.books]));
}

async function loadAdminStore(id) {
  const store = await Store.findById(id).populate(OWNER_POPULATE).lean();
  if (!store) throw notFound(STORE_NOT_FOUND);
  const books = await countBooks([store._id]);
  return toAdminStore(store, books.get(String(store._id)) ?? 0);
}

export async function listStores(req, res) {
  const { status, owner, page, limit } = req.validated.query;
  const filter = {};
  if (status) filter.status = status;
  if (owner === 'none') filter.owner_user_id = null;
  const result = await paginate(Store, filter, {
    sort: { name: 1 },
    populate: [OWNER_POPULATE],
    page,
    limit,
  });
  const books = await countBooks(
    result.items.map((store) => new mongoose.Types.ObjectId(store._id)),
  );
  res.json({
    ...result,
    items: result.items.map((store) => toAdminStore(store, books.get(String(store._id)) ?? 0)),
  });
}

export async function getStore(req, res) {
  res.json(await loadAdminStore(req.validated.params.id));
}

export async function assignOwner(req, res) {
  const { id } = req.validated.params;
  await runInTransaction((session) =>
    assignStoreOwner(id, req.validated.body.user_id, req.user._id, session),
  );
  res.json(await loadAdminStore(id));
}

export async function getStoreDeletionImpact(req, res) {
  const { id } = req.validated.params;
  if (!(await Store.exists({ _id: id }))) throw notFound(STORE_NOT_FOUND);
  const books = await StoreBook.countDocuments({ store_id: id });
  // Las reservas activas llegan con M4
  res.json({ books, active_reservations: 0 });
}

export async function deleteStore(req, res) {
  const { id } = req.validated.params;
  await runInTransaction((session) => deleteStoreCascade(id, req.user._id, session));
  res.status(204).end();
}
