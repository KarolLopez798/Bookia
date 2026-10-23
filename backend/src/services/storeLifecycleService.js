// Ciclo de vida de la librería (research V2-R14): aprobar o rechazar solicitudes, asignar y liberar
// propietarios. Cada función se ejecuta dentro de la transacción del llamante y audita sus cambios.
// La suspensión y la reactivación llegan en M4.
import { ENV } from '../config/env.js';
import { Store } from '../models/Store.js';
import { StoreApplication } from '../models/StoreApplication.js';
import { User } from '../models/User.js';
import { HttpError, fieldError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';

export const ASSIGNED_REJECTION_REASON = 'Se te asignó un establecimiento existente';

const invalidTransition = () =>
  new HttpError(409, 'INVALID_TRANSITION', 'La solicitud ya se decidió');

/** Pasa una solicitud pendiente a su estado final; 404 si no existe y 409 si ya se decidió. */
async function closeApplication(applicationId, changes, session) {
  const before = await StoreApplication.findById(applicationId).session(session);
  if (!before) throw notFound('Solicitud no encontrada');
  const updated = await StoreApplication.findOneAndUpdate(
    { _id: before._id, status: 'pending' },
    { $set: { ...changes, decided_at: new Date() } },
    { new: true, runValidators: true, session },
  );
  if (!updated) throw invalidTransition();
  return { before, updated };
}

async function setRole(user, role, actorId, session) {
  const previous = user.role;
  if (previous === role) return;
  user.role = role;
  await user.save({ session });
  await record(
    {
      userId: actorId,
      action: 'role_change',
      entityType: 'user',
      entityId: user._id,
      entityLabel: user.email,
      before: { role: previous },
      after: { role },
    },
    session,
  );
}

const auditApplication = (actorId, action, { before, updated }, session) =>
  record(
    {
      userId: actorId,
      action,
      entityType: 'store_application',
      entityId: updated._id,
      entityLabel: updated.store_name,
      before,
      after: updated,
    },
    session,
  );

/**
 * Aprueba una solicitud: la cuenta pasa a librería y se crea su establecimiento con el plazo de
 * recogida por defecto. Registra approve, role_change y store/create (principio VII).
 */
export async function approveApplication(applicationId, actorId, session) {
  const closed = await closeApplication(
    applicationId,
    { status: 'approved', decided_by: actorId },
    session,
  );
  const application = closed.updated;
  const user = await User.findById(application.user_id).session(session);
  if (!user) throw notFound('El solicitante ya no existe');
  if (user.role !== 'user' || user.status !== 'active') {
    throw new HttpError(
      409,
      'INVALID_TRANSITION',
      'La cuenta solicitante ya no es un lector activo',
    );
  }

  const [store] = await Store.create(
    [
      {
        name: application.store_name,
        address: application.address,
        opening_hours: application.opening_hours,
        phone: application.phone,
        owner_user_id: user._id,
        status: 'active',
        pickup_window_days: ENV.DEFAULT_PICKUP_DAYS,
      },
    ],
    { session },
  );
  application.store_id = store._id;
  await application.save({ session });

  await auditApplication(actorId, 'approve', closed, session);
  await setRole(user, 'store', actorId, session);
  await record(
    {
      userId: actorId,
      action: 'create',
      entityType: 'store',
      entityId: store._id,
      entityLabel: store.name,
      after: store,
    },
    session,
  );
  // Punto de extensión (M4): notificar al solicitante (application_approved)
  return application;
}

/** Rechaza una solicitud con motivo obligatorio. El lector puede enviar otra después. */
export async function rejectApplication(applicationId, reason, actorId, session) {
  const closed = await closeApplication(
    applicationId,
    { status: 'rejected', rejection_reason: reason, decided_by: actorId },
    session,
  );
  await auditApplication(actorId, 'reject', closed, session);
  // Punto de extensión (M4): notificar al solicitante (application_rejected)
  return closed.updated;
}

/**
 * Asigna una tienda sin propietario (de V1) a un lector o a una librería sin establecimiento
 * (FR-025). Si el usuario tenía una solicitud pendiente, se rechaza sola (decisión de M3).
 */
export async function assignOwner(storeId, userId, actorId, session) {
  const store = await Store.findById(storeId).session(session);
  if (!store) throw notFound('Establecimiento no encontrado');
  if (store.owner_user_id) {
    throw new HttpError(409, 'STORE_HAS_OWNER', 'El establecimiento ya tiene propietario');
  }
  const user = await User.findById(userId).session(session);
  if (!user) throw fieldError('user_id', 'La cuenta no existe');
  const hasStore = await Store.exists({ owner_user_id: user._id }).session(session);
  if (!['user', 'store'].includes(user.role) || hasStore || user.status !== 'active') {
    throw fieldError(
      'user_id',
      'La cuenta debe ser de un lector o de una librería sin establecimiento, y estar activa',
    );
  }

  const before = store.toObject();
  store.owner_user_id = user._id;
  await store.save({ session });
  await record(
    {
      userId: actorId,
      action: 'assign_owner',
      entityType: 'store',
      entityId: store._id,
      entityLabel: store.name,
      before,
      after: store,
    },
    session,
  );
  await setRole(user, 'store', actorId, session);

  const pending = await StoreApplication.findOne({ user_id: user._id, status: 'pending' }).session(
    session,
  );
  if (pending) await rejectApplication(pending._id, ASSIGNED_REJECTION_REASON, actorId, session);
  return store;
}

/**
 * Al retirar una tienda con propietario, la cuenta vuelve a ser de lector (decisión de M3) y
 * puede solicitar otra librería. Lo llama la baja en cascada de la tienda.
 */
export async function releaseStoreOwner(store, actorId, session) {
  if (!store.owner_user_id) return;
  const owner = await User.findById(store.owner_user_id).session(session);
  if (owner?.role === 'store') await setRole(owner, 'user', actorId, session);
}
