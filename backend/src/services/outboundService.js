// Avisos externos por correo y push (V3, FR-006 a FR-009; research V3-R3). Se encolan en la misma
// transacción que el aviso interno y los envía jobs/sendOutboundMessages.js, así que un fallo
// externo nunca deshace ni retrasa la operación que los provoca
import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { MAX_ATTEMPTS, OutboundMessage } from '../models/OutboundMessage.js';
import { PushSubscription } from '../models/PushSubscription.js';
import { User } from '../models/User.js';
import { createToken } from './accountTokenService.js';
import { isMailEnabled, sendMail } from './mail/mailService.js';
import { ACCOUNT_MAILS, notificationMail } from './mail/templates.js';
import { isPushEnabled, sendPush } from './push/pushSender.js';

const MINUTE_MS = 60 * 1000;
// Espera antes de cada reintento (el primero, tras el primer fallo)
export const RETRY_DELAYS_MS = [1, 5, 15, 60].map((minutes) => minutes * MINUTE_MS);
// Mientras un trabajador envía un mensaje, los demás no lo ven; si el proceso cae, reaparece
const LEASE_MS = 2 * MINUTE_MS;

// Los avisos solo van a correos confirmados: los demás pueden ser de otra persona (US2, esc. 5)
const canReceiveMail = (user) =>
  user.status === 'active' && user.notify_email !== false && Boolean(user.email_verified_at);

/** Encola un envío por cada canal activo del destinatario de cada aviso interno. */
export async function enqueueNotifications(notifications, session = null) {
  if (notifications.length === 0 || (!isMailEnabled() && !isPushEnabled())) return;
  const userIds = mongoose.trusted({ $in: notifications.map(({ user_id }) => user_id) });
  const users = await User.find(
    { _id: userIds },
    { status: 1, notify_email: 1, email_verified_at: 1 },
  )
    .session(session)
    .lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const subscriptions = isPushEnabled()
    ? await PushSubscription.find({ user_id: userIds }, { user_id: 1 }).session(session).lean()
    : [];
  const messages = notifications.flatMap((notification) => {
    const user = byId.get(String(notification.user_id));
    if (user?.status !== 'active') return [];
    const base = { user_id: user._id, kind: 'notification', notification_id: notification._id };
    const push = subscriptions
      .filter(({ user_id }) => String(user_id) === String(user._id))
      .map(({ _id }) => ({ ...base, channel: 'push', subscription_id: _id }));
    const mail = isMailEnabled() && canReceiveMail(user) ? [{ ...base, channel: 'email' }] : [];
    return [...mail, ...push];
  });
  if (messages.length > 0) await OutboundMessage.insertMany(messages, { session });
}

/** Correo de cuenta: el enlace se crea ahora, así que nunca está guardado en la cola. */
async function deliverAccountMail(user, kind) {
  if (user?.status !== 'active') return 'skipped';
  if (kind === 'email_verification' && user.email_verified_at) return 'skipped';
  const token = await createToken(user._id, kind);
  await sendMail({ to: user.email, ...ACCOUNT_MAILS[kind]({ name: user.name, token }) });
  return 'sent';
}

async function deliverEmail(message) {
  const user = await User.findById(message.user_id);
  if (message.kind !== 'notification') return deliverAccountMail(user, message.kind);
  const notification = await Notification.findById(message.notification_id);
  if (!user || !notification || !canReceiveMail(user)) return 'skipped';
  await sendMail({ to: user.email, ...notificationMail({ name: user.name, notification }) });
  return 'sent';
}

async function deliverPush(message) {
  const subscription = await PushSubscription.findById(message.subscription_id);
  if (!subscription || String(subscription.user_id) !== String(message.user_id)) return 'skipped';
  if ((await sendPush(subscription.endpoint)) === 'gone') {
    await PushSubscription.deleteOne({ _id: subscription._id });
    return 'skipped';
  }
  return 'sent';
}

/** Toma el siguiente mensaje vencido y lo envía. Devuelve su estado o null si no hay ninguno. */
export async function sendNext(now = new Date()) {
  const message = await OutboundMessage.findOneAndUpdate(
    { status: 'pending', next_attempt_at: mongoose.trusted({ $lte: now }) },
    { $set: { next_attempt_at: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } },
    { sort: { priority: -1, next_attempt_at: 1 }, new: true },
  );
  if (!message) return null;
  let changes;
  try {
    const deliver = message.channel === 'push' ? deliverPush : deliverEmail;
    changes = { status: await deliver(message), last_error: null };
  } catch (error) {
    const last_error = String(error.message).slice(0, 500);
    const delay = RETRY_DELAYS_MS[message.attempts - 1];
    changes =
      message.attempts >= MAX_ATTEMPTS
        ? { status: 'failed', last_error }
        : { status: 'pending', last_error, next_attempt_at: new Date(now.getTime() + delay) };
  }
  await OutboundMessage.updateOne({ _id: message._id }, { $set: changes });
  return changes.status;
}

/** Envía los mensajes vencidos, como mucho `limit` por pasada. Devuelve cuántos trató. */
export async function sendDueMessages(now = new Date(), limit = 100) {
  let handled = 0;
  while (handled < limit && (await sendNext(now))) handled += 1;
  return handled;
}
