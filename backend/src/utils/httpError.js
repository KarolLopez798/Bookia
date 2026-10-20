// Error HTTP con el formato del contrato: {"error": {code, message, details?}}
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (message = 'Recurso no encontrado') =>
  new HttpError(404, 'NOT_FOUND', message);

export const fieldError = (field, message) =>
  new HttpError(400, 'VALIDATION_ERROR', 'Datos no válidos', [{ field, message }]);
