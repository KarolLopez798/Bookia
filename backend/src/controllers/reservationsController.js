// Reservas del lector (FR-026, FR-027, FR-031 y FR-033): solicitar, consultar y cancelar, siempre
// sobre sus propias reservas (la de otro lector responde 404)
import { Reservation } from '../models/Reservation.js';
import {
  createReservation,
  expireAllOverdue,
  runTransition,
} from '../services/reservationService.js';
import { runInTransaction } from '../services/transaction.js';
import { paginate } from '../utils/pagination.js';
import { toPublic } from '../utils/reservationSerializer.js';

export async function reserve(req, res) {
  const { book_id, store_id } = req.validated.body;
  const reservation = await runInTransaction((session) =>
    createReservation({ userId: req.user._id, bookId: book_id, storeId: store_id }, session),
  );
  res.status(201).json(toPublic(reservation));
}

export async function listMyReservations(req, res) {
  const { status, page, limit } = req.validated.query;
  // Vencimiento al leer: nadie ve como activa una reserva vencida (research V2-R8)
  await expireAllOverdue({ user_id: req.user._id });
  const filter = { user_id: req.user._id };
  if (status) filter.status = status;
  const result = await paginate(Reservation, filter, {
    sort: { created_at: -1, _id: -1 },
    page,
    limit,
  });
  res.json({ ...result, items: result.items.map((reservation) => toPublic(reservation)) });
}

export async function cancelMyReservation(req, res) {
  const reservation = await runTransition(req.validated.params.id, 'user_cancelled', {
    userId: req.user._id,
    actorId: req.user._id,
    actorKind: 'reader',
  });
  res.json(toPublic(reservation));
}
