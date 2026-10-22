// Bloqueo de 15 minutos tras 5 intentos fallidos seguidos (FR-004, US1 escenario 3; T011)
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { PASSWORD, createReader } from '../helpers/factories.js';

const app = createApp();
const attempt = (email, password) => request(app).post('/api/auth/login').send({ email, password });

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('bloqueo por intentos fallidos', () => {
  it('bloquea tras 5 fallos y responde igual aunque la contraseña sea correcta', async () => {
    const reader = await createReader();
    for (let i = 0; i < 5; i += 1) {
      expect((await attempt(reader.email, 'Incorrecta1')).status).toBe(401);
    }
    const stored = await User.findById(reader._id);
    expect(stored.locked_until.getTime()).toBeGreaterThan(Date.now() + 14 * 60 * 1000);
    expect(stored.failed_login_count).toBe(0);

    const locked = await attempt(reader.email, PASSWORD);
    const missing = await attempt('nadie@prueba.dev', PASSWORD);
    expect(locked.status).toBe(401);
    expect(locked.body).toEqual(missing.body);
    expect(locked.headers['set-cookie']).toBeUndefined();
  });

  it('al terminar el bloqueo entra y reinicia el contador', async () => {
    const reader = await createReader();
    await attempt(reader.email, 'Incorrecta1');
    await User.updateOne(
      { _id: reader._id },
      { locked_until: new Date(Date.now() - 1000), failed_login_count: 3 },
    );
    expect((await attempt(reader.email, PASSWORD)).status).toBe(200);
    const stored = await User.findById(reader._id);
    expect(stored.failed_login_count).toBe(0);
    expect(stored.locked_until).toBeNull();
  });

  it('un acierto antes del quinto fallo reinicia el contador', async () => {
    const reader = await createReader();
    for (let i = 0; i < 4; i += 1) await attempt(reader.email, 'Incorrecta1');
    expect((await attempt(reader.email, PASSWORD)).status).toBe(200);
    await attempt(reader.email, 'Incorrecta1');
    expect((await attempt(reader.email, PASSWORD)).status).toBe(200);
  });

  it('20 fallos simultáneos dejan la cuenta bloqueada', async () => {
    const reader = await createReader();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => attempt(reader.email, 'Incorrecta1')),
    );
    expect(results.every((res) => res.status === 401)).toBe(true);
    const stored = await User.findById(reader._id);
    expect(stored.locked_until.getTime()).toBeGreaterThan(Date.now());
    expect((await attempt(reader.email, PASSWORD)).status).toBe(401);
  });
});
