import { describe, expect, it } from 'vitest';
import {
  PASSWORD_POLICY_MESSAGE,
  apiFieldErrors,
  meetsPasswordPolicy,
  validatePasswordChange,
  validateRegister,
} from '../../src/utils/accountForms.js';
import { safeNext } from '../../src/utils/safeNext.js';

describe('accountForms', () => {
  it('aplica la política de contraseñas de la API', () => {
    expect(meetsPasswordPolicy('Lectura2026')).toBe(true);
    for (const weak of ['abcdefgh', '1234567', '12345678', 'abc123']) {
      expect(meetsPasswordPolicy(weak)).toBe(false);
    }
  });

  it('valida el registro campo a campo', () => {
    expect(
      validateRegister({
        name: 'Ana',
        email: 'ana@b.dev',
        password: 'Clave1234',
        confirm: 'Clave1234',
      }),
    ).toEqual({});
    expect(validateRegister({ name: ' ', email: 'x', password: 'abc', confirm: 'abd' })).toEqual({
      name: 'El nombre es obligatorio',
      email: 'Correo no válido',
      password: PASSWORD_POLICY_MESSAGE,
      confirm: 'Las contraseñas no coinciden',
    });
  });

  it('valida el cambio de contraseña', () => {
    expect(
      validatePasswordChange({ current_password: '', new_password: 'Nueva2026', confirm: 'x' }),
    ).toEqual({
      current_password: 'Indica tu contraseña actual',
      confirm: 'Las contraseñas no coinciden',
    });
  });

  it('convierte los details de la API en errores por campo', () => {
    expect(apiFieldErrors({ details: [{ field: 'email', message: 'Mal' }] })).toEqual({
      email: 'Mal',
    });
    expect(apiFieldErrors(null)).toEqual({});
  });
});

describe('safeNext', () => {
  it('solo acepta rutas internas', () => {
    expect(safeNext('/me')).toBe('/me');
    for (const unsafe of [null, '', 'https://x.dev', '//x.dev', '/\\x.dev']) {
      expect(safeNext(unsafe)).toBe('/');
    }
  });
});
