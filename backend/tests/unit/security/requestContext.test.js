// Identidad de cada petición y lista aprobada de operaciones entre dueños (V3 T061; FR-036)
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  asSystem,
  currentIdentity,
  identifyStore,
  identifyUser,
  openRequestContext,
  runAsSystem,
} from '../../../src/security/requestContext.js';

const SRC = fileURLToPath(new URL('../../../src', import.meta.url));
const tick = (ms = 1) => new Promise((resolve) => setTimeout(resolve, ms));
const request = (fn) =>
  new Promise((resolve, reject) => {
    openRequestContext({}, {}, () => fn().then(resolve, reject));
  });

// Cada operación que necesita datos de varios dueños. Añadir una aquí exige pensar por qué
const APPROVED = [
  'controllers/authController.js: inicio de sesión',
  'controllers/authController.js: registro',
  'controllers/cronController.js: repaso diario',
  'controllers/emailVerificationController.js: confirmar correo con enlace',
  'controllers/myStoreReservationsController.js: nombre del lector de una reserva',
  'controllers/notificationSettingsController.js: cambiar de cuenta un navegador',
  'controllers/passwordResetController.js: cambiar contraseña con enlace',
  'controllers/passwordResetController.js: pedir recuperación',
  'middlewares/authenticate.js: cuenta de la sesión',
  'services/accountTokenService.js: comprobar enlace',
  'services/accountTokenService.js: correo de cuenta',
  'services/notificationService.js: avisar a otra cuenta',
  'services/reservationService.js: transición de reserva',
];

describe('contexto de la petición', () => {
  it('fuera de una petición actúa el sistema; dentro, nadie hasta identificarse', async () => {
    expect(currentIdentity().role).toBe('system');
    await request(async () => {
      expect(currentIdentity()).toMatchObject({ role: 'anonymous', userId: null });
      identifyUser({ role: 'store', _id: 'u1' });
      identifyStore({ _id: 's1' });
      await tick();
      expect(currentIdentity()).toEqual({ role: 'store', userId: 'u1', storeId: 's1' });
    });
    identifyUser({ role: 'admin', _id: 'x' });
    expect(currentIdentity().role).toBe('system');
  });

  it('no se mezcla entre peticiones simultáneas', async () => {
    const ids = Array.from({ length: 20 }, (_, index) => `u${index}`);
    const seen = await Promise.all(
      ids.map((id, index) =>
        request(async () => {
          await tick(index % 5);
          identifyUser({ role: 'user', _id: id });
          await tick(5 - (index % 5));
          return currentIdentity().userId;
        }),
      ),
    );
    expect(seen).toEqual(ids);
  });

  it('runAsSystem vale solo para su función y no deja cambiar la identidad del sistema', async () => {
    await request(async () => {
      identifyUser({ role: 'user', _id: 'u1' });
      const inside = asSystem('prueba', async (value) => {
        await tick();
        identifyUser({ role: 'user', _id: 'otro' });
        return [value, currentIdentity().role];
      });
      expect(await inside('a')).toEqual(['a', 'system']);
      await expect(runAsSystem('prueba', () => Promise.reject(new Error('fallo')))).rejects.toThrow(
        'fallo',
      );
      expect(currentIdentity()).toMatchObject({ role: 'user', userId: 'u1' });
    });
  });
});

it('las operaciones entre dueños son exactamente las aprobadas', () => {
  const found = [];
  for (const file of readdirSync(SRC, { recursive: true })) {
    if (!file.endsWith('.js') || file.endsWith('requestContext.js')) continue;
    const text = readFileSync(path.join(SRC, file), 'utf8');
    const calls = [...text.matchAll(/\b(?:runAsSystem|asSystem)\(/g)].length;
    const reasons = [...text.matchAll(/\b(?:runAsSystem|asSystem)\(\s*'([^']+)'/g)];
    expect(reasons, `${file}: el motivo debe ser un texto literal`).toHaveLength(calls);
    for (const [, reason] of reasons) found.push(`${file.replaceAll('\\', '/')}: ${reason}`);
  }
  expect(found.sort()).toEqual(APPROVED);
});
