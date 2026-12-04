// Reservas de la librería de la sesión (FR-028 a FR-031, FR-033 y FR-037). Toda consulta filtra
// por req.store._id: la reserva de otra librería responde 404 (FR-024). Aceptar, rechazar y
// cancelar exigen la tienda activa dentro de la transacción; confirmar la recogida, no (D7)
import { Reservation } from '../models/Reservation.js';
import { runAsSystem } from '../security/requestContext.js';
import { expireAllOverdue, runTransition } from '../services/reservationService.js';
import { paginate } from '../utils/pagination.js';
import { toPublic } from '../utils/reservationSerializer.js';

export async function listStoreReservations(req, res) {
  const { status, page, limit } = req.validated.query;
  await expireAllOverdue({ store_id: req.store._id });
  const filter = { store_id: req.store._id };
  if (status) filter.status = status;
  const result = await paginate(Reservation, filter, {
    sort: { created_at: -1, _id: -1 },
    page,
    limit,
  });
  // Solo el nombre del lector: la librería no ve su correo
  await runAsSystem('nombre del lector de una reserva', () =>
    Reservation.populate(result.items, { path: 'user_id', select: 'name' }),
  );
  res.json({
    ...result,
    items: result.items.map((reservation) => toPublic(reservation, { withReader: true })),
  });
}

async function act(req, res, action, { note, requireActiveStore = true } = {}) {
  const reservation = await runTransition(req.validated.params.id, action, {
    storeId: req.store._id,
    ownerId: req.user._id,
    actorId: req.user._id,
    actorKind: 'store',
    requireActiveStore,
    note,
  });
  res.json(toPublic(reservation));
}

export const acceptReservation = (req, res) => act(req, res, 'accept');

export const rejectReservation = (req, res) =>
  act(req, res, 'store_rejected', { note: req.validated.body?.note });

export const cancelReservation = (req, res) =>
  act(req, res, 'store_cancelled', { note: req.validated.body.note });

export const pickupReservation = (req, res) =>
  act(req, res, 'picked_up', { requireActiveStore: false });
