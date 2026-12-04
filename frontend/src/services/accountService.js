// Recuperación de la contraseña y verificación del correo (V3, contracts/rest-api.md)
import { apiRequest } from './apiClient.js';

const resetPath = (token) => `/auth/passwordReset/${encodeURIComponent(token)}`;

export const requestPasswordReset = (email) =>
  apiRequest('/auth/passwordReset', { method: 'POST', body: { email } });

/** Comprueba el enlace sin gastarlo; falla con 410 si no vale. */
export const checkPasswordReset = (token) => apiRequest(resetPath(token));

export const resetPassword = (token, password) =>
  apiRequest(resetPath(token), { method: 'POST', body: { password } });

export const verifyEmail = (token) =>
  apiRequest(`/auth/emailVerification/${encodeURIComponent(token)}`, { method: 'POST' });

export const resendVerification = () => apiRequest('/me/emailVerification', { method: 'POST' });
