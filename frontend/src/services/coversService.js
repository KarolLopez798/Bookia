// Portadas subidas: /api/covers (V3, contracts/rest-api.md § Portadas)
import { apiRequest } from './apiClient.js';

const COVER_PATH = '/api/covers/';

/** Sube una imagen ya reducida y devuelve su id, que se envía como cover_file_id del libro. */
export async function uploadCover(blob) {
  return (await apiRequest('/covers', { method: 'POST', file: blob })).cover_file_id;
}

export const coverFileUrl = (id) => `${COVER_PATH}${id}`;

/** Id de la portada si es una imagen subida, o null si es una dirección externa. */
export const coverFileId = (url) =>
  url?.startsWith(COVER_PATH) ? url.slice(COVER_PATH.length) : null;
