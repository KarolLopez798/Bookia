// En producción, Express entrega también la SPA compilada (V3, research V3-R13): un solo origen y
// las mismas cabeceras de seguridad que la API. Solo archivos, sin renderizado en el servidor
import path from 'node:path';
import express, { Router } from 'express';

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export function serveSpa(directory) {
  const router = Router();
  // Los archivos de assets/ llevan su huella en el nombre: un cambio es siempre otro archivo
  router.use(
    '/assets',
    express.static(path.join(directory, 'assets'), { immutable: true, maxAge: YEAR_MS }),
  );
  // index.html, sw.js y demás se vuelven a comprobar siempre
  const revalidate = (res) => res.set('Cache-Control', 'no-cache');
  router.use(express.static(directory, { index: false, setHeaders: revalidate }));
  // Rutas de la aplicación (/books/123): la página. Un archivo que no existe sigue siendo un 404
  router.get('/{*path}', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/') || path.extname(req.path)) {
      return next();
    }
    revalidate(res);
    return res.sendFile('index.html', { root: directory });
  });
  return router;
}
