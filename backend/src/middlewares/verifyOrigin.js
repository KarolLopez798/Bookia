// Solo la aplicación de Bookia usa la API desde un navegador (V3, FR-037 y FR-038; research V3-R12)
import cors from 'cors';
import { ENV } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
// Comparación exacta de esquema, dominio y puerto: sin comodines ni «null»
const isAllowed = (origin) => ENV.ALLOWED_ORIGINS.includes(origin);

const withCors = cors({ origin: true, credentials: true });

/** Cabeceras de CORS solo para los orígenes de la lista; a los demás, ninguna. */
export function allowOwnOrigins(req, res, next) {
  res.vary('Origin');
  if (!isAllowed(req.get('origin'))) return next();
  return withCors(req, res, next);
}

/**
 * Rechaza, antes de leer el cuerpo, las escrituras que llegan desde otra web. CORS por sí solo
 * impide leer la respuesta, no que la petición se ejecute. Sin `Origin` (herramientas, no
 * navegadores) se aceptan: siguen necesitando sesión y rol.
 */
export function verifyOrigin(req, _res, next) {
  if (SAFE_METHODS.includes(req.method)) return next();
  const origin = req.get('origin');
  const foreign = origin ? !isAllowed(origin) : req.get('sec-fetch-site') === 'cross-site';
  if (foreign) {
    throw new HttpError(403, 'ORIGIN_NOT_ALLOWED', 'Esta petición no viene de Bookia');
  }
  return next();
}
