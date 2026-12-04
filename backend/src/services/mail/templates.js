// Textos de los correos: asunto, texto plano y HTML con el mismo contenido. Todo lo que viene de
// los datos (títulos, nombres de librerías, motivos) se escapa en el HTML
import { ENV } from '../../config/env.js';

const SUBJECTS = {
  reservation_requested: 'Tienes una solicitud de reserva nueva',
  reservation_accepted: 'Aceptaron tu reserva',
  reservation_rejected: 'Rechazaron tu reserva',
  reservation_cancelled: 'Se canceló una reserva',
  reservation_expired: 'Venció una reserva',
  reservation_picked_up: 'Recogiste tu reserva',
  application_approved: 'Tu librería ya está en Bookia',
  application_rejected: 'Respuesta a tu solicitud de librería',
  store_suspended: 'Tu librería está suspendida',
  price_review_approved: 'Se aprobó un precio de tu librería',
  price_review_rejected: 'Se rechazó un precio de tu librería',
};

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ENTITIES[char]);

/** Dirección completa de una ruta de la SPA. */
export const appUrl = (path) => new URL(path, ENV.APP_BASE_URL).href;

const block = (content) => `<p style="margin:0 0 16px">${escapeHtml(content)}</p>`;

/** Monta un correo: saludo, párrafos, un botón y una nota final. */
export function buildMail({ subject, name, paragraphs, action, footer }) {
  const greeting = `Hola, ${name}:`;
  const html = [
    '<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f5f2ea;',
    'color:#172b4d;font:16px/1.5 Arial,sans-serif">',
    '<div style="max-width:520px;margin:0 auto;padding:24px;background:#ffffff;',
    'border:1px solid #e1e4e8;border-radius:6px">',
    '<p style="margin:0 0 16px;font:24px Georgia,serif">Bookia</p>',
    block(greeting),
    ...paragraphs.map(block),
    `<p style="margin:0 0 16px"><a href="${escapeHtml(action.url)}" style="display:inline-block;`,
    'padding:12px 20px;border-radius:8px;background:#172b4d;color:#ffffff;font-weight:bold;',
    `text-decoration:none">${escapeHtml(action.label)}</a></p>`,
    `<p style="margin:0;color:#596579;font-size:14px">${escapeHtml(footer)}</p>`,
    '</div></body></html>',
  ].join('');
  const text = [greeting, ...paragraphs, `${action.label}: ${action.url}`, footer].join('\n\n');
  return { subject, text, html };
}

/** Correos de cuenta por tipo de enlace (FR-011 y FR-012). */
export const ACCOUNT_MAILS = {
  password_reset: ({ name, token }) =>
    buildMail({
      subject: 'Elige una contraseña nueva · Bookia',
      name,
      paragraphs: [
        'Recibimos una petición para cambiar la contraseña de tu cuenta de Bookia.',
        'El enlace sirve una sola vez y caduca en 1 hora. Al usarlo se cerrarán tus sesiones abiertas.',
      ],
      action: { label: 'Elegir contraseña', url: appUrl(`/resetPassword/${token}`) },
      footer: 'Si no lo pediste, ignora este correo: tu contraseña no cambia.',
    }),
  email_verification: ({ name, token }) =>
    buildMail({
      subject: 'Confirma tu correo · Bookia',
      name,
      paragraphs: [
        'Confirma que este correo es tuyo para reservar libros, escribir reseñas y recibir avisos.',
        'El enlace caduca en 24 horas.',
      ],
      action: { label: 'Confirmar correo', url: appUrl(`/verifyEmail/${token}`) },
      footer: 'Si no creaste una cuenta en Bookia, ignora este correo.',
    }),
};

/** Correo de un aviso interno: el mismo texto y un enlace a su página (FR-009). */
export function notificationMail({ name, notification }) {
  return buildMail({
    subject: `${SUBJECTS[notification.type] ?? 'Tienes un aviso nuevo'} · Bookia`,
    name,
    paragraphs: [notification.message],
    action: { label: 'Ver en Bookia', url: appUrl(notification.link ?? '/notifications') },
    footer: 'Puedes dejar de recibir estos correos en tu cuenta de Bookia, en la sección «Avisos».',
  });
}
