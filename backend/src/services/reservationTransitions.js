// Tabla de transiciones de las reservas y sus efectos (FR-028 a FR-032, data-model.md
// § Transiciones). Es lógica pura: reservationService aplica los cambios en la base de datos.
export const DAY_MS = 24 * 60 * 60 * 1000;
export const READER_LINK = '/me/reservations';
export const STORE_LINK = '/store/reservations';

/** Transiciones permitidas por FR-028; los estados que no aparecen son finales. */
export const VALID_TRANSITIONS = {
  pending: ['accepted', 'rejected', 'cancelled', 'expired'],
  accepted: ['picked_up', 'cancelled', 'expired'],
};

export const canTransition = (from, to) => (VALID_TRANSITIONS[from] ?? []).includes(to);

/**
 * Acciones posibles: estados de origen, destino y avisos (tipo de notificación por destinatario).
 * Salvo `accept`, el nombre de cada acción es el close_reason que deja en la reserva.
 */
export const ACTIONS = {
  accept: { from: ['pending'], to: 'accepted', notify: { reader: 'reservation_accepted' } },
  store_rejected: { from: ['pending'], to: 'rejected', notify: { reader: 'reservation_rejected' } },
  // D7: al suspender la librería, sus pendientes se rechazan
  store_suspended: {
    from: ['pending'],
    to: 'rejected',
    notify: { reader: 'reservation_rejected' },
  },
  user_cancelled: {
    from: ['pending', 'accepted'],
    to: 'cancelled',
    notify: { store: 'reservation_cancelled' },
  },
  store_cancelled: {
    from: ['accepted'],
    to: 'cancelled',
    notify: { reader: 'reservation_cancelled' },
  },
  book_removed: {
    from: ['pending', 'accepted'],
    to: 'cancelled',
    notify: { reader: 'reservation_cancelled' },
  },
  store_removed: {
    from: ['pending', 'accepted'],
    to: 'cancelled',
    notify: { reader: 'reservation_cancelled' },
  },
  // V3: se desactivó la cuenta del lector, que ya no puede entrar a ver el aviso
  account_deactivated: {
    from: ['pending', 'accepted'],
    to: 'cancelled',
    notify: { store: 'reservation_cancelled' },
  },
  // V3: el lector pasó a administrador, un rol que no reserva ni gestiona reservas
  account_role_changed: {
    from: ['pending', 'accepted'],
    to: 'cancelled',
    notify: { store: 'reservation_cancelled' },
  },
  pending_expired: {
    from: ['pending'],
    to: 'expired',
    notify: { reader: 'reservation_expired', store: 'reservation_expired' },
  },
  pickup_expired: {
    from: ['accepted'],
    to: 'expired',
    notify: { reader: 'reservation_expired', store: 'reservation_expired' },
  },
  // La recogida no avisa a nadie (data-model.md § Transiciones)
  picked_up: { from: ['accepted'], to: 'picked_up', notify: {} },
};

/** `expire` depende del estado: sin respuesta (pendiente) o sin recoger (aceptada). */
export const resolveAction = (action, status) => {
  if (action !== 'expire') return action;
  return status === 'accepted' ? 'pickup_expired' : 'pending_expired';
};

/** Efectos sobre los contadores al pasar de `from` a `to` (research V2-R7). */
export function effectsOf(from, to) {
  return {
    hold: to === 'accepted',
    release: from === 'accepted' && (to === 'cancelled' || to === 'expired'),
    consume: from === 'accepted' && to === 'picked_up',
    closes: to !== 'accepted',
  };
}

/** Campos que cambian en la reserva al aplicar la acción. */
export function changesFor(action, { now, pickupDays, note, actorId } = {}) {
  const { to } = ACTIONS[action];
  if (to === 'accepted') {
    const deadline = new Date(now.getTime() + pickupDays * DAY_MS);
    return { status: to, accepted_at: now, pickup_deadline: deadline, expires_at: deadline };
  }
  return {
    status: to,
    is_active: false,
    expires_at: null,
    closed_at: now,
    close_reason: action,
    close_note: note ?? null,
    closed_by: actorId ?? null,
  };
}

const withNote = (text, note) => (note ? `${text} Motivo: ${note}` : text);
const days = (count) => `${count} ${count === 1 ? 'día' : 'días'}`;

// Textos de cada aviso por destinatario; r es la reserva (con sus copias) y c el contexto
const MESSAGES = {
  accept: (r, c) => ({
    reader: `${r.store_name} aceptó tu reserva de «${r.book_title}». Tienes ${days(c.pickupDays)} para recogerla.`,
  }),
  store_rejected: (r, c) => ({
    reader: withNote(`${r.store_name} rechazó tu reserva de «${r.book_title}».`, c.note),
  }),
  store_suspended: (r) => ({
    reader: `Tu reserva de «${r.book_title}» se rechazó porque ${r.store_name} está suspendida.`,
  }),
  user_cancelled: (r) => ({ store: `Un lector canceló su reserva de «${r.book_title}».` }),
  store_cancelled: (r, c) => ({
    reader: withNote(`${r.store_name} canceló tu reserva de «${r.book_title}».`, c.note),
  }),
  book_removed: (r) => ({
    reader: `Tu reserva de «${r.book_title}» se canceló porque el libro se retiró del catálogo.`,
  }),
  store_removed: (r) => ({
    reader: `Tu reserva de «${r.book_title}» se canceló porque ${r.store_name} ya no está en Bookia.`,
  }),
  account_deactivated: (r) => ({
    store: `La reserva de «${r.book_title}» se canceló porque se desactivó la cuenta del lector.`,
  }),
  account_role_changed: (r) => ({
    store: `La reserva de «${r.book_title}» se canceló porque la cuenta del lector ya no puede reservar.`,
  }),
  pending_expired: (r) => ({
    reader: `Tu reserva de «${r.book_title}» en ${r.store_name} venció sin respuesta.`,
    store: `Venció sin respuesta la reserva de «${r.book_title}».`,
  }),
  pickup_expired: (r) => ({
    reader: `Tu reserva de «${r.book_title}» en ${r.store_name} venció sin recogerse.`,
    store: `Venció sin recogerse la reserva de «${r.book_title}».`,
  }),
  picked_up: () => ({}),
};

const LINKS = { reader: READER_LINK, store: STORE_LINK };

/** Avisos de una transición: [{to: 'reader'|'store', type, message, link}]. */
export function noticesFor(action, reservation, context = {}) {
  const texts = MESSAGES[action](reservation, context);
  return Object.entries(ACTIONS[action].notify).map(([to, type]) => ({
    to,
    type,
    message: texts[to],
    link: LINKS[to],
  }));
}

/** Aviso a la librería de una solicitud nueva (FR-034). */
export const requestNotice = (reservation) => ({
  to: 'store',
  type: 'reservation_requested',
  message: `Nueva solicitud de reserva de «${reservation.book_title}».`,
  link: STORE_LINK,
});
