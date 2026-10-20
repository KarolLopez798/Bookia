// Configuración pública y géneros: /api/config y /api/genres
import { apiRequest } from './apiClient.js';

let configPromise = null;

/** La configuración no cambia mientras la app está abierta: se pide una sola vez. */
export function getConfig() {
  configPromise ??= apiRequest('/config').catch((error) => {
    configPromise = null;
    throw error;
  });
  return configPromise;
}

export const listGenres = () => apiRequest('/genres');
