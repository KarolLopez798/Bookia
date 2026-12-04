// Crea la aplicación Express sin arrancar el servidor (así la usan también las pruebas)
import cookieParser from 'cookie-parser';
import express from 'express';
import { ENV } from './config/env.js';
import { deliverAfterResponse } from './middlewares/deliverAfterResponse.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { notFound } from './middlewares/notFound.js';
import { noStore, securityHeaders } from './middlewares/securityHeaders.js';
import { serveSpa } from './middlewares/serveSpa.js';
import { allowOwnOrigins, verifyOrigin } from './middlewares/verifyOrigin.js';
import { apiRoutes } from './routes/index.js';
import { openRequestContext } from './security/requestContext.js';

/**
 * `spaDirectory`: carpeta de la SPA compilada; sin ella solo se sirve la API (desarrollo y Vercel).
 * `waitUntil`: solo en una función; envía los avisos externos después de cada respuesta.
 */
export function createApp({ spaDirectory, waitUntil } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Detrás del proxy del alojamiento, la IP del visitante llega en X-Forwarded-For: sin esto, los
  // límites de peticiones tratarían a todos los visitantes como uno solo
  if (ENV.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use('/api', noStore, allowOwnOrigins, verifyOrigin);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  // Antes del contexto de la petición: enviar avisos es trabajo del sistema
  if (waitUntil) app.use('/api', deliverAfterResponse(waitUntil));
  app.use('/api', openRequestContext, apiRoutes);
  if (spaDirectory) app.use(serveSpa(spaDirectory));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
