// Notificaciones de la cuenta de la sesión (FR-035): listar, contar las no leídas y marcarlas
// como leídas. Nadie ve ni marca las de otra cuenta (404)
import { Notification } from '../models/Notification.js';
import { notFound } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';

const toNotification = (notification) => ({
  id: String(notification._id),
  type: notification.type,
  message: notification.message,
  link: notification.link ?? null,
  read_at: notification.read_at ?? null,
  created_at: notification.created_at,
});

export async function listNotifications(req, res) {
  const { unread, page, limit } = req.validated.query;
  const result = await paginate(
    Notification,
    { user_id: req.user._id, ...(unread ? { read_at: null } : {}) },
    { sort: { created_at: -1, _id: -1 }, page, limit },
  );
  res.json({ ...result, items: result.items.map(toNotification) });
}

export async function unreadCount(req, res) {
  const count = await Notification.countDocuments({ user_id: req.user._id, read_at: null });
  res.json({ count });
}

export async function markRead(req, res) {
  const { id } = req.validated.params;
  if (!(await Notification.exists({ _id: id, user_id: req.user._id }))) {
    throw notFound('Notificación no encontrada');
  }
  // Conserva la fecha de la primera lectura
  await Notification.updateOne({ _id: id, read_at: null }, { $set: { read_at: new Date() } });
  res.status(204).end();
}

export async function markAllRead(req, res) {
  await Notification.updateMany(
    { user_id: req.user._id, read_at: null },
    { $set: { read_at: new Date() } },
  );
  res.status(204).end();
}
