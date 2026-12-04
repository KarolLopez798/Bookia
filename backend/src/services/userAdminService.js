// Gestión de cuentas por el administrador (V3, FR-001 a FR-005; research V3-R1). Las funciones que
// cambian algo se ejecutan dentro de la transacción del llamante y auditan sus cambios
import mongoose from 'mongoose';
import { PushSubscription } from '../models/PushSubscription.js';
import { Reservation } from '../models/Reservation.js';
import { Store } from '../models/Store.js';
import { StoreApplication } from '../models/StoreApplication.js';
import { User } from '../models/User.js';
import { isEmailConfirmed } from '../utils/emailConfirmed.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { closeActiveFor } from './reservationService.js';
import { rejectApplication, suspendStore } from './storeLifecycleService.js';

const USER_NOT_FOUND = 'Cuenta no encontrada';

/** Qué se verá afectado al desactivar la cuenta: lo muestra el diálogo de confirmación. */
export async function deactivationImpact(userId) {
  if (!(await User.exists({ _id: userId }))) throw notFound(USER_NOT_FOUND);
  const [activeReservations, application, store] = await Promise.all([
    Reservation.countDocuments({ user_id: userId, is_active: true }),
    StoreApplication.exists({ user_id: userId, status: 'pending' }),
    Store.findOne({ owner_user_id: userId }, { name: 1, status: 1 }).lean(),
  ]);
  const countByStatus = (status) => Reservation.countDocuments({ store_id: store._id, status });
  const [pending, accepted] = store
    ? await Promise.all([countByStatus('pending'), countByStatus('accepted')])
    : [];
  return {
    active_reservations: activeReservations,
    pending_application: Boolean(application),
    store: store && {
      id: String(store._id),
      name: store.name,
      status: store.status,
      pending_reservations: pending,
      accepted_reservations: accepted,
    },
  };
}

/**
 * Exige otro administrador activo además de `userId`. Contar no basta: dos transacciones que
 * cambian cuentas distintas no chocan entre sí. Al escribir `admin_lock` en todos los
 * administradores activos, la segunda entra en conflicto, se reintenta y ve el recuento correcto.
 */
async function assertOtherActiveAdmin(userId, session) {
  const admins = { role: 'admin', status: 'active' };
  await User.updateMany(admins, { $inc: { admin_lock: 1 } }, { session, timestamps: false });
  const others = await User.countDocuments({
    ...admins,
    _id: mongoose.trusted({ $ne: userId }),
  }).session(session);
  if (others === 0) {
    throw new HttpError(409, 'LAST_ADMIN', 'Tiene que quedar al menos un administrador activo');
  }
}

async function setStatus(user, status, { reason, actorId }, session) {
  const previous = user.status;
  // Subir token_version cierra las sesiones abiertas y evita que revivan al reactivar la cuenta
  const updated = await User.findByIdAndUpdate(
    user._id,
    { $set: { status }, $inc: { token_version: 1 } },
    { new: true, runValidators: true, session },
  );
  await record(
    {
      userId: actorId,
      action: 'status_change',
      entityType: 'user',
      entityId: user._id,
      entityLabel: user.email,
      before: { status: previous },
      after: { status, ...(reason ? { reason } : {}) },
    },
    session,
  );
  return updated;
}

/** Cierra lo que la cuenta tenía abierto como lector: reservas activas y solicitud pendiente. */
async function closeReaderActivity(userId, { closeReason, rejection, actorId }, session) {
  await closeActiveFor({ user_id: userId }, closeReason, actorId, session);
  const application = await StoreApplication.findOne({
    user_id: userId,
    status: 'pending',
  }).session(session);
  if (application) await rejectApplication(application._id, rejection, actorId, session);
}

/**
 * Desactiva una cuenta: cierra sus sesiones, cancela sus reservas activas, rechaza su solicitud de
 * librería pendiente y suspende su librería con las reglas de D7 (FR-003).
 */
export async function deactivateUser(userId, { reason = null, actorId }, session) {
  const user = await User.findById(userId).session(session);
  if (!user) throw notFound(USER_NOT_FOUND);
  if (String(user._id) === String(actorId)) {
    throw new HttpError(409, 'CANNOT_DISABLE_SELF', 'No puedes desactivar tu propia cuenta');
  }
  if (user.status === 'disabled') {
    throw new HttpError(409, 'ALREADY_DISABLED', 'La cuenta ya está desactivada');
  }
  if (user.role === 'admin') await assertOtherActiveAdmin(user._id, session);

  const updated = await setStatus(user, 'disabled', { reason, actorId }, session);
  await PushSubscription.deleteMany({ user_id: user._id }, { session });
  await closeReaderActivity(
    user._id,
    {
      closeReason: 'account_deactivated',
      rejection: 'La cuenta solicitante se desactivó',
      actorId,
    },
    session,
  );
  const store = await Store.findOne({ owner_user_id: user._id, status: 'active' }).session(session);
  if (store) {
    const detail = reason ? `: ${reason}` : '';
    await suspendStore(store._id, `Se desactivó la cuenta propietaria${detail}`, actorId, session);
  }
  return updated;
}

/** Reactiva una cuenta. Su librería sigue suspendida hasta que el administrador la active. */
export async function reactivateUser(userId, actorId, session) {
  const user = await User.findById(userId).session(session);
  if (!user) throw notFound(USER_NOT_FOUND);
  if (user.status === 'active') {
    throw new HttpError(409, 'ALREADY_ACTIVE', 'La cuenta ya está activa');
  }
  return setStatus(user, 'active', { actorId }, session);
}

/** Cambia el rol sin cerrar la sesión: cada petición lee el rol de la base (FR-025). */
async function setRole(user, role, actorId, session) {
  const updated = await User.findByIdAndUpdate(
    user._id,
    { $set: { role } },
    { new: true, runValidators: true, session },
  );
  await record(
    {
      userId: actorId,
      action: 'role_change',
      entityType: 'user',
      entityId: user._id,
      entityLabel: user.email,
      before: { role: user.role },
      after: { role },
    },
    session,
  );
  return updated;
}

/** Nombra administrador a un lector activo con el correo confirmado (FR-023). */
export async function grantAdmin(userId, actorId, session) {
  const user = await User.findById(userId).session(session);
  if (!user) throw notFound(USER_NOT_FOUND);
  if (user.role !== 'user') {
    throw new HttpError(409, 'NOT_A_READER', 'Solo un lector puede pasar a ser administrador');
  }
  if (user.status !== 'active') {
    throw new HttpError(409, 'ACCOUNT_DISABLED', 'La cuenta está desactivada: reactívala antes');
  }
  if (!isEmailConfirmed(user)) {
    throw new HttpError(409, 'EMAIL_NOT_VERIFIED', 'La cuenta todavía no ha confirmado su correo');
  }
  await closeReaderActivity(
    user._id,
    {
      closeReason: 'account_role_changed',
      rejection: 'La cuenta solicitante pasó a ser administradora',
      actorId,
    },
    session,
  );
  return setRole(user, 'admin', actorId, session);
}

/** Devuelve un administrador al rol de lector, salvo que sea el último activo (FR-024). */
export async function revokeAdmin(userId, actorId, session) {
  const user = await User.findById(userId).session(session);
  if (!user) throw notFound(USER_NOT_FOUND);
  if (user.role !== 'admin') {
    throw new HttpError(409, 'NOT_AN_ADMIN', 'La cuenta no es administradora');
  }
  await assertOtherActiveAdmin(user._id, session);
  return setRole(user, 'user', actorId, session);
}

/** Una librería cuyo propietario está desactivado no puede activarse: nadie la atendería. */
export async function assertStoreOwnerEnabled(storeId, session) {
  const store = await Store.findById(storeId, { owner_user_id: 1 }).session(session);
  if (!store?.owner_user_id) return;
  if (await User.exists({ _id: store.owner_user_id, status: 'disabled' }).session(session)) {
    throw new HttpError(
      409,
      'OWNER_DISABLED',
      'La cuenta propietaria está desactivada. Reactívala antes de activar la librería',
    );
  }
}
