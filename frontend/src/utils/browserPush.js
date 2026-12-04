// Avisos push de este navegador (V3, research V3-R4): permiso, service worker y suscripción
export const isPushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const isPushBlocked = () => isPushSupported() && Notification.permission === 'denied';

/** La suscripción de este navegador, o null. No registra nada si todavía no existe. */
export async function getBrowserSubscription() {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Clave pública en base64url convertida a los bytes que pide pushManager.subscribe. */
export function decodePublicKey(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

export const SUBSCRIBE_TIMEOUT_MS = 20_000;

/** El servicio de avisos del navegador (Google, Mozilla o Apple) puede no contestar nunca. */
function withTimeout(promise) {
  let timer;
  const expired = new Promise((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error('El servicio de avisos del navegador no responde. Prueba más tarde')),
      SUBSCRIBE_TIMEOUT_MS,
    );
  });
  return Promise.race([promise, expired]).finally(() => clearTimeout(timer));
}

/** Pide permiso y suscribe este navegador. Devuelve null si el permiso se deniega. */
export async function subscribeBrowser(publicKey) {
  if ((await Notification.requestPermission()) !== 'granted') return null;
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  // Una suscripción anterior puede ser de otras claves VAPID, y entonces no serviría
  await (await pushManager.getSubscription())?.unsubscribe();
  return withTimeout(
    pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodePublicKey(publicKey),
    }),
  );
}
