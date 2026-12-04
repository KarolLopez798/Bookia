// Textos en español de los estados y motivos de cierre de las reservas (FR-028, FR-033)
export const RESERVATION_STATUS_LABELS = {
  pending: 'Pendiente',
  accepted: 'Aceptada',
  rejected: 'Rechazada',
  cancelled: 'Cancelada',
  picked_up: 'Recogida',
  expired: 'Vencida',
};

// Neutros: los leen tanto el lector como la librería
export const CLOSE_REASON_LABELS = {
  user_cancelled: 'La canceló el lector',
  store_cancelled: 'La canceló la librería',
  store_rejected: 'La rechazó la librería',
  store_suspended: 'La librería está suspendida',
  pending_expired: 'La librería no respondió a tiempo',
  pickup_expired: 'No se recogió dentro del plazo',
  book_removed: 'El libro se retiró del catálogo',
  store_removed: 'La librería ya no está en Bookia',
  account_deactivated: 'Se desactivó la cuenta del lector',
  account_role_changed: 'La cuenta del lector ya no puede reservar',
  picked_up: 'Recogida en la librería',
};

// Filtros por estado de los listados ('' = todas)
export const RESERVATION_FILTERS = [
  { value: '', label: 'Todas' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'accepted', label: 'Aceptadas' },
  { value: 'picked_up', label: 'Recogidas' },
  { value: 'cancelled', label: 'Canceladas' },
  { value: 'rejected', label: 'Rechazadas' },
  { value: 'expired', label: 'Vencidas' },
];

export const reservationStatusLabel = (status) => RESERVATION_STATUS_LABELS[status] ?? status;

/** Motivo legible del cierre; cadena vacía si la reserva sigue activa. */
export const closeReasonLabel = (reason) => (reason ? (CLOSE_REASON_LABELS[reason] ?? reason) : '');

/** Pendiente o aceptada: todavía se puede actuar sobre ella. */
export const isActiveReservation = (status) => status === 'pending' || status === 'accepted';
