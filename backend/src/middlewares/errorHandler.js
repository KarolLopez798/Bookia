// Traduce cualquier error al formato del contrato sin exponer trazas (contracts/rest-api.md)
import mongoose from 'mongoose';
import { HttpError } from '../utils/httpError.js';

// Códigos de conflicto según los campos del índice único que ha saltado
const DUPLICATE_KEY_CODES = [
  { fields: ['email'], code: 'EMAIL_TAKEN', message: 'Ya existe una cuenta con ese correo' },
  { fields: ['isbn'], code: 'ISBN_TAKEN', message: 'Ya existe un libro con ese ISBN' },
  { fields: ['name_search'], code: 'NAME_TAKEN', message: 'Ya existe un registro con ese nombre' },
  // Índice único parcial de store_applications: una sola solicitud pendiente por lector
  {
    fields: ['user_id'],
    code: 'APPLICATION_PENDING',
    message: 'Ya tienes una solicitud pendiente',
  },
  {
    fields: ['store_id', 'book_id'],
    code: 'ALREADY_ASSOCIATED',
    message: 'El libro ya está asociado a ese establecimiento',
  },
];

// details es una lista de errores por campo en los 400, o un objeto con datos del conflicto en
// algunos 409 (por ejemplo, los candidatos de POSSIBLE_DUPLICATES)
const hasDetails = (details) =>
  Array.isArray(details) ? details.length > 0 : details !== null && typeof details === 'object';

function sendError(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (hasDetails(details)) body.error.details = details;
  res.status(status).json(body);
}

function duplicateKeyError(error) {
  const keys = Object.keys(error.keyPattern ?? {})
    .sort()
    .join(',');
  const match = DUPLICATE_KEY_CODES.find(({ fields }) => [...fields].sort().join(',') === keys);
  return match ?? { code: 'CONFLICT', message: 'El registro ya existe' };
}

export function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError) {
    return sendError(res, error.status, error.code, error.message, error.details);
  }
  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((item) => ({
      field: item.path,
      message: item instanceof mongoose.Error.CastError ? 'Valor no válido' : item.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Datos no válidos', details);
  }
  if (error instanceof mongoose.Error.CastError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Datos no válidos', [
      { field: error.path, message: 'Valor no válido' },
    ]);
  }
  if (error?.code === 11000) {
    const { code, message } = duplicateKeyError(error);
    return sendError(res, 409, code, message);
  }
  if (error?.type === 'entity.parse.failed') {
    return sendError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es un JSON válido');
  }
  if (error?.type === 'entity.too.large') {
    return sendError(res, 400, 'VALIDATION_ERROR', 'El cuerpo de la petición es demasiado grande');
  }
  console.error('Error inesperado:', error);
  return sendError(res, 500, 'INTERNAL_ERROR', 'Error interno del servidor');
}
