// Gestión de puntos de venta por el administrador (historia 3)
import { Store } from '../models/Store.js';
import { StoreBook } from '../models/StoreBook.js';
import { record } from '../services/auditService.js';
import { deleteStoreCascade } from '../services/cascadeService.js';
import { runInTransaction } from '../services/transaction.js';
import { notFound } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';
import { toStoreJson } from '../utils/serializers.js';

const STORE_NOT_FOUND = 'Establecimiento no encontrado';

const auditStore = (req, action, store, before, session) =>
  record(
    {
      userId: req.user._id,
      action,
      entityType: 'store',
      entityId: store._id,
      entityLabel: store.name,
      before,
      after: store,
    },
    session,
  );

export async function listStores(req, res) {
  const { page, limit } = req.validated.query;
  const result = await paginate(Store, {}, { sort: { name: 1 }, page, limit });
  res.json({ ...result, items: result.items.map(toStoreJson) });
}

export async function getStore(req, res) {
  const store = await Store.findById(req.validated.params.id).lean();
  if (!store) throw notFound(STORE_NOT_FOUND);
  res.json(toStoreJson(store));
}

export async function createStore(req, res) {
  const store = await runInTransaction(async (session) => {
    const [created] = await Store.create([req.validated.body], { session });
    await auditStore(req, 'create', created, null, session);
    return created;
  });
  res.status(201).json(toStoreJson(store));
}

export async function updateStore(req, res) {
  const store = await runInTransaction(async (session) => {
    const current = await Store.findById(req.validated.params.id).session(session);
    if (!current) throw notFound(STORE_NOT_FOUND);
    const before = current.toObject();
    current.set(req.validated.body);
    await current.save({ session });
    await auditStore(req, 'update', current, before, session);
    return current;
  });
  res.json(toStoreJson(store));
}

export async function getStoreDeletionImpact(req, res) {
  const { id } = req.validated.params;
  if (!(await Store.exists({ _id: id }))) throw notFound(STORE_NOT_FOUND);
  const books = await StoreBook.countDocuments({ store_id: id });
  // Las reservas llegan con la historia 5
  res.json({ books, active_reservations: 0 });
}

export async function deleteStore(req, res) {
  const { id } = req.validated.params;
  await runInTransaction((session) => deleteStoreCascade(id, req.user._id, session));
  res.status(204).end();
}
