// Dominios de portadas permitidos y Content Security Policy (T108; decisión del usuario del
// 2026-10-24). Sin dependencias: lo usan la API (config/env.js, validadores y helmet) y también
// frontend/vite.config.js, que inyecta la misma CSP en el index.html de la SPA al compilar.

/** Por defecto, solo las portadas de Open Library (las que usa el catálogo de demostración). */
export const DEFAULT_COVER_HOSTS = 'covers.openlibrary.org';

const HOST_PATTERN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/**
 * Convierte «covers.openlibrary.org, books.google.com» en una lista de dominios en minúsculas.
 * Lanza un error si algún elemento no es un nombre de dominio (sin esquema, ruta ni puerto).
 */
export function parseCoverHosts(text = DEFAULT_COVER_HOSTS) {
  const hosts = [
    ...new Set(
      String(text)
        .split(',')
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  const invalid = hosts.filter((host) => !HOST_PATTERN.test(host));
  if (hosts.length === 0 || invalid.length > 0) {
    throw new Error(
      `COVER_HOSTS debe ser una lista de dominios separados por comas${
        invalid.length ? ` (no válidos: ${invalid.join(', ')})` : ''
      }`,
    );
  }
  return hosts;
}

/** ¿Es una dirección https cuyo dominio está exactamente en la lista? */
export function isAllowedCoverUrl(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Directivas de la CSP. Las imágenes solo pueden venir del propio sitio, de data: (la portada
 * genérica) y de los dominios de portadas permitidos.
 */
export function cspDirectives(hosts) {
  return {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', ...hosts.map((host) => `https://${host}`)],
    'connect-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
}

/** La CSP como texto, para la etiqueta <meta http-equiv="Content-Security-Policy"> de la SPA. */
export function cspString(hosts) {
  return Object.entries(cspDirectives(hosts))
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}
