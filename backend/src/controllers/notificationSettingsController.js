// Canales de aviso de la cuenta de la sesión (V3, FR-007): correo y navegadores con push
import { ENV } from '../config/env.js';
import { PushSubscription } from '../models/PushSubscription.js';
import { User } from '../models/User.js';
import { runAsSystem } from '../security/requestContext.js';
import { isMailEnabled } from '../services/mail/mailService.js';
import { HttpError, notFound } from '../utils/httpError.js';

const MAX_SUBSCRIPTIONS = 10;

// `endpoint` permite al navegador reconocer cuál de las suscripciones es la suya
const toSubscription = (subscription) => ({
  id: String(subscription._id),
  endpoint: subscription.endpoint,
  user_agent: subscription.user_agent ?? null,
  created_at: subscription.created_at,
});

async function loadSettings(user) {
  const subscriptions = await PushSubscription.find({ user_id: user._id })
    .sort({ created_at: 1 })
    .lean();
  return {
    email: user.notify_email !== false,
    email_available: isMailEnabled(),
    push_public_key: ENV.VAPID_PUBLIC_KEY ?? null,
    push_subscriptions: subscriptions.map(toSubscription),
  };
}

export async function getSettings(req, res) {
  res.json(await loadSettings(req.user));
}

export async function updateSettings(req, res) {
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { notify_email: req.validated.body.email } },
    { new: true },
  );
  res.json(await loadSettings(user));
}

/** Activa push en este navegador. Repetirlo no duplica la suscripción. */
export async function subscribe(req, res) {
  if (!ENV.VAPID_PUBLIC_KEY) {
    throw new HttpError(409, 'PUSH_UNAVAILABLE', 'Los avisos del navegador no están disponibles');
  }
  const userAgent = (req.get('user-agent') ?? '').slice(0, 300) || null;
  // El navegador puede estar suscrito con la cuenta de otra persona que lo usó antes
  const subscription = await runAsSystem('cambiar de cuenta un navegador', () =>
    PushSubscription.findOneAndUpdate(
      { endpoint: req.validated.body.endpoint },
      { $set: { user_id: req.user._id, user_agent: userAgent } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ),
  );
  // Los navegadores más antiguos dejan sitio a los nuevos
  const oldest = await PushSubscription.find({ user_id: req.user._id }, { _id: 1 })
    .sort({ created_at: -1, _id: -1 })
    .skip(MAX_SUBSCRIPTIONS)
    .lean();
  for (const { _id } of oldest) await PushSubscription.deleteOne({ _id });
  res.status(201).json(toSubscription(subscription));
}

/** Quita este navegador, también al cerrar sesión. Si ya no estaba, no pasa nada. */
export async function unsubscribe(req, res) {
  await PushSubscription.deleteOne({
    endpoint: req.validated.body.endpoint,
    user_id: req.user._id,
  });
  res.status(204).end();
}

/** Quita otro de los navegadores de la cuenta. */
export async function removeSubscription(req, res) {
  const { deletedCount } = await PushSubscription.deleteOne({
    _id: req.validated.params.id,
    user_id: req.user._id,
  });
  if (deletedCount === 0) throw notFound('Navegador no encontrado');
  res.status(204).end();
}
