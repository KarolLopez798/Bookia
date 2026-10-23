// Validación en el cliente de reseñas y reportes, con las mismas reglas que la API (FR-041, FR-047)

export const MAX_COMMENT_LENGTH = 2000;
export const MAX_REPORT_DESCRIPTION = 500;
export const RATING_VALUES = [1, 2, 3, 4, 5];

/** Errores por campo de una reseña; un objeto vacío significa que se puede enviar. */
export function validateReview({ rating, comment }) {
  const errors = {};
  if (!RATING_VALUES.includes(rating)) errors.rating = 'Elige una calificación de 1 a 5 estrellas';
  const text = (comment ?? '').trim();
  if (!text) errors.comment = 'Escribe un comentario';
  else if (text.length > MAX_COMMENT_LENGTH) {
    errors.comment = `El comentario no puede superar ${MAX_COMMENT_LENGTH} caracteres`;
  }
  return errors;
}

/** Errores por campo de un reporte: el motivo es obligatorio y «Otro» exige descripción. */
export function validateReport({ reason, description }) {
  const errors = {};
  const text = (description ?? '').trim();
  if (!reason) errors.reason = 'Elige un motivo';
  else if (reason === 'other' && !text) errors.description = 'Describe el motivo del reporte';
  if (text.length > MAX_REPORT_DESCRIPTION) {
    errors.description = `La descripción no puede superar ${MAX_REPORT_DESCRIPTION} caracteres`;
  }
  return errors;
}

/** Texto del número de lectores: «1 lector» o «n lectores». */
export const readersLabel = (count) => (count === 1 ? '1 lector' : `${count} lectores`);
