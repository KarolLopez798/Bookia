// Ciclo de vida de la librería (research V2-R14): aprobar o rechazar solicitudes, asignar y liberar
// propietarios, y suspender o reactivar (M4). Cada función se ejecuta dentro de la transacción del
// llamante, audita sus cambios y notifica a los afectados.
import { ENV } from '../config/env.js';
import { Store } from '../models/Store.js';
import { StoreApplication } from '../models/StoreApplication.js';
import { User } from '../models/User.js';
import { HttpError, fieldError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { notify } from './notificationService.js';
import { refreshStoreOffers } from './offerStatsService.js';
import { closeActiveFor } from './reservationService.js';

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
  await notify(
    user._id,
    {
      type: 'application_approved',
      message: `Se aprobó tu solicitud: «${store.name}» ya es tu librería en Bookia.`,
      link: '/store',
      entityType: 'store_application',
      entityId: application._id,
    },
    session,
  );
  return application;
}

/** Rechaza una solicitud con motivo obligatorio y avisa al solicitante, que puede enviar otra. */
export async function rejectApplication(applicationId, reason, actorId, session) {
  const closed = await closeApplication(
    applicationId,
    { status: 'rejected', rejection_reason: reason, decided_by: actorId },
    session,
  );
  await auditApplication(actorId, 'reject', closed, session);
  await notify(
    closed.updated.user_id,
    {
      type: 'application_rejected',
      message: `Se rechazó tu solicitud de librería «${closed.updated.store_name}». Motivo: ${reason}`,
      link: '/me/storeApplication',
      entityType: 'store_application',
      entityId: closed.updated._id,
    },
    session,
  );
  return closed.updated;
}

/**
 * Asigna una tienda sin propietario (de V1) a un lector que tenga una solicitud de librería
 * pendiente (FR-025; T112, decisión del usuario del 2026-10-24). La solicitud se aprueba
 * vinculada a la tienda asignada y el lector recibe el aviso de aprobación.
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
  const pending = await StoreApplication.findOne({ user_id: user._id, status: 'pending' }).session(
    session,
  );
  if (!pending) {
    throw fieldError('user_id', 'Solo se puede asignar a un lector con una solicitud pendiente');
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

  const closed = await closeApplication(
    pending._id,
    { status: 'approved', decided_by: actorId, store_id: store._id },
    session,
  );
  await auditApplication(actorId, 'approve', closed, session);
  await notify(
    user._id,
    {
      type: 'application_approved',
      message: `Se aprobó tu solicitud: se te asignó la librería «${store.name}» en Bookia.`,
      link: '/store',
      entityType: 'store_application',
      entityId: pending._id,
    },
    session,
  );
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

const auditStore = (actorId, action, before, after, session) =>
  record(
    {
      userId: actorId,
      action,
      entityType: 'store',
      entityId: after._id,
      entityLabel: after.name,
      before,
      after,
    },
    session,
  );

/** Cambia el estado con una actualización condicional; 404 si no existe y 409 si ya lo tiene. */
async function setStoreStatus(storeId, from, changes, session) {
  const before = await Store.findById(storeId).session(session);
  if (!before) throw notFound('Establecimiento no encontrado');
  const after = await Store.findOneAndUpdate(
    { _id: before._id, status: from },
    { $set: changes },
    { new: true, runValidators: true, session },
  );
  if (!after) {
    const message =
      from === 'active' ? 'La librería ya está suspendida' : 'La librería ya está activa';
    throw new HttpError(409, 'INVALID_TRANSITION', message);
  }
  return { before, after };
}

/**
 * Suspende una librería (FR-036 y FR-037, D7): sus reservas pendientes pasan a rechazadas con aviso
 * a los lectores, las aceptadas siguen vigentes hasta su recogida o vencimiento y sus ofertas dejan
 * de contar en los resúmenes del catálogo. Avisa también a la librería.
 */
export async function suspendStore(storeId, reason, actorId, session) {
  const { before, after: store } = await setStoreStatus(
    storeId,
    'active',
    { status: 'suspended', suspended_at: new Date(), suspension_reason: reason },
    session,
  );
  await auditStore(actorId, 'suspend', before, store, session);
  const rejected = await closeActiveFor(
    { store_id: store._id, status: 'pending' },
    'store_suspended',
    actorId,
    session,
  );
  await refreshStoreOffers(store._id, session);
  await notify(
    store.owner_user_id,
    {
      type: 'store_suspended',
      message: `Tu librería «${store.name}» está suspendida. Motivo: ${reason}`,
      link: '/store',
      entityType: 'store',
      entityId: store._id,
    },
    session,
  );
  return { store, rejected };
}

/** Reactiva una librería suspendida: recupera la gestión y vuelve a la ficha pública (FR-036). */
export async function activateStore(storeId, actorId, session) {
  const { before, after: store } = await setStoreStatus(
    storeId,
    'suspended',
    { status: 'active', suspended_at: null, suspension_reason: null },
    session,
  );
  await auditStore(actorId, 'activate', before, store, session);
  await refreshStoreOffers(store._id, session);
  return store;
}
