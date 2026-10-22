// Validación en el cliente de los formularios de cuenta, con los mismos mensajes que la API (FR-001)

export const PASSWORD_POLICY_MESSAGE =
  'La contraseña debe tener al menos 8 caracteres, con letras y números';

export const meetsPasswordPolicy = (value) =>
  value.length >= 8 && /[A-Za-z]/.test(value) && /[0-9]/.test(value);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Errores por campo del registro; un objeto vacío significa que se puede enviar. */
export function validateRegister({ name, email, password, confirm }) {
  const errors = {};
  if (!name.trim()) errors.name = 'El nombre es obligatorio';
  if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Correo no válido';
  if (!meetsPasswordPolicy(password)) errors.password = PASSWORD_POLICY_MESSAGE;
  if (confirm !== password) errors.confirm = 'Las contraseñas no coinciden';
  return errors;
}

/** Errores por campo del cambio de contraseña. */
export function validatePasswordChange({ current_password, new_password, confirm }) {
  const errors = {};
  if (!current_password) errors.current_password = 'Indica tu contraseña actual';
  if (!meetsPasswordPolicy(new_password)) errors.new_password = PASSWORD_POLICY_MESSAGE;
  if (confirm !== new_password) errors.confirm = 'Las contraseñas no coinciden';
  return errors;
}

/** Convierte los `details` de un ApiError en {campo: mensaje}. */
export const apiFieldErrors = (error) =>
  Object.fromEntries((error?.details ?? []).map(({ field, message }) => [field, message]));

export const ROLE_LABELS = { user: 'Lector', store: 'Librería', admin: 'Administración' };
