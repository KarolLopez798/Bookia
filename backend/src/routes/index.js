// Monta todos los routers de la API bajo /api
import { Router } from 'express';
import { authorsController } from '../controllers/authorsController.js';
import { publishersController } from '../controllers/publishersController.js';
import { authRoutes } from './authRoutes.js';
import { booksRoutes } from './booksRoutes.js';
import { configRoutes } from './configRoutes.js';
import { createNamedResourceRoutes } from './namedResourceRoutes.js';
import { profileRoutes } from './profileRoutes.js';
import { storesRoutes } from './storesRoutes.js';

export const apiRoutes = Router();

apiRoutes.use('/', configRoutes);
apiRoutes.use('/auth', authRoutes);
apiRoutes.use('/me', profileRoutes);
apiRoutes.use('/books', booksRoutes);
apiRoutes.use('/authors', createNamedResourceRoutes(authorsController));
apiRoutes.use('/publishers', createNamedResourceRoutes(publishersController));
apiRoutes.use('/stores', storesRoutes);
