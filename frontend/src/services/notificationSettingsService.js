// Canales de aviso de la cuenta (V3, contracts/rest-api.md § Avisos externos)
import { getBrowserSubscription } from '../utils/browserPush.js';
import { apiRequest } from './apiClient.js';

export const getNotificationSettings = () => apiRequest('/me/notificationSettings');

export const updateNotificationSettings = (changes) =>
  apiRequest('/me/notificationSettings', { method: 'PATCH', body: changes });

export const addPushSubscription = (endpoint) =>
  apiRequest('/me/pushSubscriptions', { method: 'POST', body: { endpoint } });

export const removePushSubscription = (id) =>
  apiRequest(`/me/pushSubscriptions/${encodeURIComponent(id)}`, { method: 'DELETE' });

/**
 * Deja de recibir avisos en este navegador. Se llama también al cerrar sesión: si algo falla, la
 * sesión se cierra igualmente.
 */
export async function removeBrowserSubscription() {
  const subscription = await getBrowserSubscription();
  if (!subscription) return;
  await apiRequest('/me/pushSubscriptions/unsubscribe', {
    method: 'POST',
    body: { endpoint: subscription.endpoint },
  });
  await subscription.unsubscribe();
}
