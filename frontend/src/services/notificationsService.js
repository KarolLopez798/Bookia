// Notificaciones internas de la cuenta: /api/notifications (contracts/rest-api.md § Notificaciones)
import { apiRequest } from './apiClient.js';

export const listNotifications = ({ page } = {}) =>
  apiRequest('/notifications', { query: { page } });

export const getUnreadCount = () => apiRequest('/notifications/unreadCount');

export const markNotificationRead = (id) =>
  apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });

export const markAllNotificationsRead = () =>
  apiRequest('/notifications/readAll', { method: 'POST' });
