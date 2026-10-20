// Opciones comunes de los esquemas: timestamps en snake_case y serialización con `id`
export const TIMESTAMPS = { createdAt: 'created_at', updatedAt: 'updated_at' };

/**
 * Opciones de toJSON que exponen `id` en lugar de `_id` y ocultan campos internos.
 */
export function jsonOptions(hiddenFields = []) {
  return {
    versionKey: false,
    transform(_doc, ret) {
      ret.id = String(ret._id);
      delete ret._id;
      for (const field of hiddenFields) delete ret[field];
      return ret;
    },
  };
}

export const isInteger = {
  validator: (value) => value === null || value === undefined || Number.isInteger(value),
  message: 'Debe ser un número entero',
};
