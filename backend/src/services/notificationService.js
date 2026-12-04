// Notificaciones internas (FR-034 y FR-035, research V2-R9). Se crean dentro de la transacción que
// provoca el aviso, así que desaparecen si la operación se revierte
import { MAX_MESSAGE_LENGTH, Notification } from '../models/Notification.js';
import { runAsSystem } from '../security/requestContext.js';
import { enqueueNotifications } from './outboundService.js';

const truncate = (text) =>
  text.length <= MAX_MESSAGE_LENGTH ? text : `${text.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;

/**
 * Crea un aviso para cada destinatario (un id o una lista; los vacíos se ignoran, por ejemplo una
 * tienda de V1 sin propietario) y encola sus avisos externos (V3). Devuelve las notificaciones.
 */
export async function notify(
  userIds,
  { type, message, link = null, entityType = null, entityId = null },
  session,
) {
  const recipients = [...new Set([userIds].flat().filter(Boolean).map(String))];
  if (recipients.length === 0) return [];
  // Quien provoca el aviso casi nunca es quien lo recibe
  return runAsSystem('avisar a otra cuenta', async () => {
    const notifications = await Notification.insertMany(
      recipients.map((userId) => ({
        user_id: userId,
        type,
        message: truncate(message),
        link,
        entity_type: entityType,
        entity_id: entityId,
      })),
      { session },
    );
    await enqueueNotifications(notifications, session);
    return notifications;
  });
}
