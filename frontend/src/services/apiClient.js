// Cliente HTTP de la API: misma base /api, cookie de sesión y errores con el formato del contrato
// (contracts/rest-api.md § Convenciones)

export const UNAUTHORIZED_EVENT = 'auth:unauthorized';

// Rutas cuyo 401 forma parte del flujo normal y no debe cerrar la sesión de la interfaz
const SILENT_401_PATHS = ['/auth/login', '/auth/me'];

export class ApiError extends Error {
  constructor({ status, code, message, details }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details ?? [];
  }
}

function buildUrl(path, query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const search = params.toString();
  return `/api${path}${search ? `?${search}` : ''}`;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Hace una petición a la API y devuelve el JSON, o null si la respuesta es 204. `file` envía un
 * archivo (Blob) tal cual, con su tipo, en lugar de un cuerpo JSON.
 */
export async function apiRequest(path, { method = 'GET', body, file, query } = {}) {
  const hasBody = body !== undefined;
  const jsonHeaders = hasBody ? { 'Content-Type': 'application/json' } : undefined;
  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      credentials: 'include',
      headers: file ? { 'Content-Type': file.type } : jsonHeaders,
      body: file ?? (hasBody ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'No se pudo conectar con el servidor',
    });
  }

  if (response.status === 204) return null;
  const data = await readJson(response);
  if (response.ok) return data;

  if (response.status === 401 && !SILENT_401_PATHS.includes(path)) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  const error = data?.error ?? {};
  throw new ApiError({
    status: response.status,
    code: error.code ?? 'INTERNAL_ERROR',
    message: error.message ?? 'Ha ocurrido un error inesperado',
    details: error.details,
  });
}
