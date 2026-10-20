// Rutas públicas de configuración: /api/config y /api/genres
import { Router } from 'express';
import { getConfig, listGenres } from '../controllers/configController.js';

export const configRoutes = Router();

configRoutes.get('/config', getConfig);
configRoutes.get('/genres', listGenres);
