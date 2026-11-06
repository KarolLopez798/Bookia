// Dominios de portadas permitidos y Content Security Policy (T108; decisión del usuario del
// 2026-10-24). Sin dependencias: lo usan la API (config/env.js, validadores y helmet) y también
// frontend/vite.config.js, que inyecta la misma CSP en el index.html de la SPA al compilar.

/** Por defecto, solo las portadas de Open Library (las que usa el catálogo de demostración). */
export const DEFAULT_COVER_HOSTS = 'covers.openlibrary.org';

/**
 * Destinos a los que redirige cada dominio de portadas. La CSP también se aplica al destino de una
 * redirección, así que sin ellos el navegador bloquea la imagen: covers.openlibrary.org responde
 * con un 302 a archive.org, que redirige a su vez a un servidor ia*.us.archive.org. Solo se
 * añaden a la CSP: cover_url sigue aceptando únicamente los dominios de COVER_HOSTS.
 */
export const COVER_REDIRECT_HOSTS = {
  'covers.openlibrary.org': ['archive.org', '*.archive.org'],
};

/** Orígenes de imagen de la CSP: los dominios permitidos y después los destinos de sus redirecciones. */
export function coverImageSources(hosts) {
  const redirects = hosts.flatMap((host) => COVER_REDIRECT_HOSTS[host] ?? []);
  return [...new Set([...hosts, ...redirects])].map((host) => `https://${host}`);
}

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
 * genérica), de los dominios de portadas permitidos y de los destinos de sus redirecciones.
 */
export function cspDirectives(hosts) {
  return {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    // Lora e Inter se sirven desde /fonts de la propia SPA: sin Google Fonts
    'style-src': ["'self'"],
    'font-src': ["'self'"],
    'img-src': ["'self'", 'data:', ...coverImageSources(hosts)],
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
