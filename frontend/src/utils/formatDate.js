// Fechas en español con la zona horaria del navegador (solicitudes y, desde M4, reservas)
const DATE_TIME = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

/** Formatea una fecha ISO o Date; devuelve una cadena vacía si no es válida. */
export function formatDateTime(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : DATE_TIME.format(date);
}
