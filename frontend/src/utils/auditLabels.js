// Textos del registro de acciones (data-model.md § AuditLog). Un código sin texto se muestra tal cual

export const ENTITY_TYPE_LABELS = {
  book: 'Libro',
  author: 'Autor',
  publisher: 'Editorial',
  store: 'Librería',
  store_book: 'Inventario',
  user: 'Cuenta',
  reservation: 'Reserva',
  store_application: 'Solicitud de librería',
  review: 'Reseña',
  review_report: 'Reporte de reseña',
  price_review: 'Revisión de precio',
};

export const ACTION_LABELS = {
  create: 'Alta',
  update: 'Edición',
  delete: 'Baja',
  status_change: 'Cambio de estado',
  role_change: 'Cambio de rol',
  approve: 'Aprobación',
  reject: 'Rechazo',
  suspend: 'Suspensión',
  activate: 'Reactivación',
  assign_owner: 'Asignación de propietario',
  hide: 'Ocultación',
  unhide: 'Vuelta a mostrar',
  delete_permanent: 'Eliminación por moderación',
  restore: 'Restauración',
  dismiss: 'Reporte descartado',
  password_change: 'Cambio de contraseña',
};

export const entityTypeLabel = (code) => ENTITY_TYPE_LABELS[code] ?? code;
export const actionLabel = (code) => ACTION_LABELS[code] ?? code;
