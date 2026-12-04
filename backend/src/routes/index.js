// Monta todos los routers de la API bajo /api
import { Router } from 'express';
import { authorsController } from '../controllers/authorsController.js';
import { runDailyTasks } from '../controllers/cronController.js';
import { publishersController } from '../controllers/publishersController.js';
import { adminRoutes } from './adminRoutes.js';
import { adminUsersRoutes } from './adminUsersRoutes.js';
import { auditLogsRoutes } from './auditLogsRoutes.js';
import { authRoutes } from './authRoutes.js';
import { booksRoutes } from './booksRoutes.js';
import { configRoutes } from './configRoutes.js';
import { coversRoutes } from './coversRoutes.js';
import { favoritesRoutes } from './favoritesRoutes.js';
import { createNamedResourceRoutes } from './namedResourceRoutes.js';
import { myStoreRoutes } from './myStoreRoutes.js';
import { notificationsRoutes } from './notificationsRoutes.js';
import { priceReviewsRoutes } from './priceReviewsRoutes.js';
import { profileRoutes } from './profileRoutes.js';
import { rankingsRoutes } from './rankingsRoutes.js';
import { reservationsRoutes } from './reservationsRoutes.js';
import { reviewReportsRoutes } from './reviewReportsRoutes.js';
import { bookReviewsRoutes, reviewsRoutes } from './reviewsRoutes.js';
import { storeApplicationsRoutes } from './storeApplicationsRoutes.js';
import { storesRoutes } from './storesRoutes.js';

export const apiRoutes = Router();

// V3: repaso diario en Vercel; sin CRON_SECRET responde 404
apiRoutes.get('/cron/daily', runDailyTasks);
apiRoutes.use('/', configRoutes);
apiRoutes.use('/auth', authRoutes);
apiRoutes.use('/me', profileRoutes);
apiRoutes.use('/books', booksRoutes);
apiRoutes.use('/covers', coversRoutes);
apiRoutes.use('/authors', createNamedResourceRoutes(authorsController));
apiRoutes.use('/publishers', createNamedResourceRoutes(publishersController));
apiRoutes.use('/myStore', myStoreRoutes);
apiRoutes.use('/stores', storesRoutes);
apiRoutes.use('/storeApplications', storeApplicationsRoutes);
// M5: favoritos, reseñas y reportes del lector
apiRoutes.use('/favorites', favoritesRoutes);
apiRoutes.use('/books/:id/reviews', bookReviewsRoutes);
apiRoutes.use('/reviews', reviewsRoutes);
apiRoutes.use('/reservations', reservationsRoutes);
apiRoutes.use('/notifications', notificationsRoutes);
// M6: rankings, moderación y paneles del administrador
apiRoutes.use('/rankings', rankingsRoutes);
apiRoutes.use('/reviewReports', reviewReportsRoutes);
// V3: gestión de usuarios
apiRoutes.use('/admin/users', adminUsersRoutes);
apiRoutes.use('/admin', adminRoutes);
apiRoutes.use('/auditLogs', auditLogsRoutes);
// Fase 7b: revisión de precios altos de las librerías (T111)
apiRoutes.use('/priceReviews', priceReviewsRoutes);
