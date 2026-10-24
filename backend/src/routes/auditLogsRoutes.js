// Registro de acciones: /api/auditLogs (solo admin y solo lectura). No hay rutas para modificar
// ni borrar entradas, así que PUT, PATCH y DELETE responden 404 (FR-053)
import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditLogsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { auditLogsQuerySchema } from '../validators/adminValidators.js';

export const auditLogsRoutes = Router();

auditLogsRoutes.get(
  '/',
  authenticate,
  requireRole('admin'),
  validate({ query: auditLogsQuerySchema }),
  listAuditLogs,
);
