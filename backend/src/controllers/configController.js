// Configuración pública y lista de géneros
import { ENV } from '../config/env.js';
import { Genre } from '../models/Genre.js';
import { MAX_PICKUP_DAYS, MIN_PICKUP_DAYS } from '../models/Store.js';

export function getConfig(_req, res) {
  res.json({
    currency: ENV.CURRENCY,
    max_active_reservations: ENV.MAX_ACTIVE_RESERVATIONS,
    pending_ttl_days: ENV.PENDING_TTL_DAYS,
    pickup_ttl_days: ENV.PICKUP_TTL_DAYS,
    pickup_window: { min: MIN_PICKUP_DAYS, max: MAX_PICKUP_DAYS, default: ENV.DEFAULT_PICKUP_DAYS },
    // Cada cuánto consulta la SPA las notificaciones no leídas (decisión de M4)
    notification_poll_ms: ENV.NOTIFICATION_POLL_MS,
  });
}

export async function listGenres(_req, res) {
  const genres = await Genre.find({}, { name: 1, slug: 1 }).sort({ name: 1 }).lean();
  res.json(genres.map(({ _id, name, slug }) => ({ id: String(_id), name, slug })));
}
