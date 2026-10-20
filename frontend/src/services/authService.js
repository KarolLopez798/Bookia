// Sesión: /api/auth (contracts/rest-api.md § Autenticación)
import { apiRequest } from './apiClient.js';

export const login = (email, password) =>
  apiRequest('/auth/login', { method: 'POST', body: { email, password } });

export const logout = () => apiRequest('/auth/logout', { method: 'POST' });

export const me = () => apiRequest('/auth/me');
