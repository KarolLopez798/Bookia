// Bookia como función (Vercel; V3-R14). No hay un proceso siempre encendido: la conexión se abre con
// la primera petición y se reutiliza, y los avisos salen después de responder en lugar de cada 30 s
import { once } from 'node:events';
import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { describeDbError } from './utils/dbErrors.js';

// Cada copia de la función abre pocas conexiones: Atlas M0 admite 500 en total
const MAX_POOL_SIZE = 10;
const PATH_PARAM = '__path';

/**
 * vercel.json envía /api/* a esta función y añade la ruta en `__path`, por si la dirección original
 * no llegara. Deja la petición como la envió el navegador.
 */
export function restoreUrl(url) {
  const parsed = new URL(url, 'http://bookia');
  const path = parsed.searchParams.get(PATH_PARAM);
  if (path === null) return url;
  parsed.searchParams.delete(PATH_PARAM);
  if (/^\/api(\/index(\.js)?)?\/?$/.test(parsed.pathname)) parsed.pathname = `/api/${path}`;
  return parsed.pathname + parsed.search;
}

/** Vercel añade a la petición y a la respuesta atajos que taparían los de Express. */
function removeHelpers(req, res) {
  for (const name of ['body', 'cookies', 'query']) Reflect.deleteProperty(req, name);
  for (const name of ['status', 'json', 'send', 'redirect']) Reflect.deleteProperty(res, name);
}

function sendUnavailable(res) {
  res.statusCode = 503;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const message = 'Bookia no está disponible en este momento. Prueba en unos minutos';
  res.end(JSON.stringify({ error: { code: 'UNAVAILABLE', message } }));
}

/** `waitUntil(promesa)`: lo que ofrece la plataforma para seguir trabajando tras responder. */
export function createHandler({
  waitUntil,
  connect = () => connectDb(undefined, { autoSync: false, maxPoolSize: MAX_POOL_SIZE }),
}) {
  const app = createApp({ waitUntil });
  let connection = null;
  return async function handler(req, res) {
    removeHelpers(req, res);
    req.url = restoreUrl(req.url);
    try {
      // Las peticiones simultáneas comparten el intento; si falla, la siguiente prueba otra vez
      connection ??= connect();
      await connection;
    } catch (error) {
      connection = null;
      console.error(`No se pudo conectar a MongoDB: ${describeDbError(error)}`);
      return sendUnavailable(res);
    }
    const closed = once(res, 'close');
    app(req, res);
    return closed;
  };
}
