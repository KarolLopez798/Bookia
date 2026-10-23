// Monta todos los routers de la API bajo /api
import { Router } from 'express';
import { authorsController } from '../controllers/authorsController.js';
import { publishersController } from '../controllers/publishersController.js';
import { authRoutes } from './authRoutes.js';
import { booksRoutes } from './booksRoutes.js';
import { configRoutes } from './configRoutes.js';
import { createNamedResourceRoutes } from './namedResourceRoutes.js';
import { myStoreRoutes } from './myStoreRoutes.js';
import { notificationsRoutes } from './notificationsRoutes.js';
import { profileRoutes } from './profileRoutes.js';
import { reservationsRoutes } from './reservationsRoutes.js';
import { storeApplicationsRoutes } from './storeApplicationsRoutes.js';
import { storesRoutes } from './storesRoutes.js';

export const apiRoutes = Router();

apiRoutes.use('/', configRoutes);
apiRoutes.use('/auth', authRoutes);
apiRoutes.use('/me', profileRoutes);
apiRoutes.use('/books', booksRoutes);
apiRoutes.use('/authors', createNamedResourceRoutes(authorsController));
apiRoutes.use('/publishers', createNamedResourceRoutes(publishersController));
apiRoutes.use('/myStore', myStoreRoutes);
apiRoutes.use('/stores', storesRoutes);
apiRoutes.use('/storeApplications', storeApplicationsRoutes);
apiRoutes.use('/reservations', reservationsRoutes);
apiRoutes.use('/notifications', notificationsRoutes);
