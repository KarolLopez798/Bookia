// Crea la aplicación Express sin arrancar el servidor (así la usan también las pruebas)
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { ENV } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { cspDirectives } from './utils/contentSecurityPolicy.js';
import { notFound } from './middlewares/notFound.js';
import { apiRoutes } from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // CSP con los dominios de portadas permitidos (T108); la SPA lleva la misma en su index.html
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { ...cspDirectives(ENV.COVER_HOSTS), 'frame-ancestors': ["'none'"] },
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (ENV.CORS_ORIGIN) app.use(cors({ origin: ENV.CORS_ORIGIN, credentials: true }));
  app.use('/api', apiRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
