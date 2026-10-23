// Reservas: las del lector (/api/reservations) y las de la librería de la sesión
// (/api/myStore/reservations). contracts/rest-api.md § Reservas del lector y § Mi librería
import { apiRequest } from './apiClient.js';

const readerPath = (id) => `/reservations/${encodeURIComponent(id)}`;
const storePath = (id) => `/myStore/reservations/${encodeURIComponent(id)}`;

export const createReservation = ({ book_id, store_id }) =>
  apiRequest('/reservations', { method: 'POST', body: { book_id, store_id } });

export const listMyReservations = ({ status, page } = {}) =>
  apiRequest('/reservations/mine', { query: { status, page } });

export const cancelMyReservation = (id) =>
  apiRequest(`${readerPath(id)}/cancel`, { method: 'POST' });

export const listStoreReservations = ({ status, page } = {}) =>
  apiRequest('/myStore/reservations', { query: { status, page } });

export const acceptReservation = (id) => apiRequest(`${storePath(id)}/accept`, { method: 'POST' });

// La nota al rechazar es opcional
export const rejectReservation = (id, note) =>
  apiRequest(`${storePath(id)}/reject`, { method: 'POST', body: note ? { note } : {} });

// Cancelar una aceptada exige el motivo (FR-031)
export const cancelStoreReservation = (id, note) =>
  apiRequest(`${storePath(id)}/cancel`, { method: 'POST', body: { note } });

export const pickupReservation = (id) => apiRequest(`${storePath(id)}/pickup`, { method: 'POST' });
