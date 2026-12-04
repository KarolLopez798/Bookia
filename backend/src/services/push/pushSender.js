// Envío de avisos push sin contenido (research V3-R4): el service worker pide después el texto a la
// API, así que nada personal sale de Bookia
import { ENV } from '../../config/env.js';
import { vapidAuthorization } from './vapid.js';

// Servicios push de los navegadores. El endpoint lo envía el cliente: sin esta lista, la API haría
// peticiones a cualquier dirección que le indiquen
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
];
const TTL_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10000;

export function isAllowedPushEndpoint(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      url.protocol === 'https:' &&
      url.port === '' &&
      url.username === '' &&
      PUSH_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
    );
  } catch {
    return false;
  }
}

export const isPushEnabled = () => Boolean(ENV.VAPID_PUBLIC_KEY);

/** Devuelve 'sent' o 'gone' (la suscripción ya no existe); lanza si hay que reintentar. */
export async function sendPush(endpoint) {
  if (!isAllowedPushEndpoint(endpoint)) return 'gone';
  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Authorization: vapidAuthorization(endpoint, {
        publicKey: ENV.VAPID_PUBLIC_KEY,
        privateKey: ENV.VAPID_PRIVATE_KEY,
        subject: ENV.VAPID_SUBJECT,
      }),
      TTL: String(TTL_SECONDS),
    },
  });
  if (response.status === 404 || response.status === 410) return 'gone';
  if (!response.ok) throw new Error(`El servicio push respondió ${response.status}`);
  return 'sent';
}
