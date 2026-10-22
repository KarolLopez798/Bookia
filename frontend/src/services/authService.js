// Sesión y cuenta propia: /api/auth y /api/me (specs/002-bookia-v2/contracts/rest-api.md)
import { apiRequest } from './apiClient.js';

export const login = (email, password) =>
  apiRequest('/auth/login', { method: 'POST', body: { email, password } });

export const register = ({ name, email, password }) =>
  apiRequest('/auth/register', { method: 'POST', body: { name, email, password } });

export const logout = () => apiRequest('/auth/logout', { method: 'POST' });

export const me = () => apiRequest('/auth/me');

export const updateProfile = ({ name }) => apiRequest('/me', { method: 'PATCH', body: { name } });

export const changePassword = ({ current_password, new_password }) =>
  apiRequest('/me/password', { method: 'POST', body: { current_password, new_password } });
