// Registro público de lectores (FR-001, US1 escenarios 1 y 2; T010)
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';

const app = createApp();
const VALID = { name: 'Lectora Uno', email: 'lectora@prueba.dev', password: 'Lectura2026' };

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('POST /api/auth/register', () => {
  it('crea un lector con la sesión iniciada y la contraseña con hash bcrypt', async () => {
    const res = await request(app).post('/api/auth/register').send(VALID);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Lectora Uno', email: VALID.email, role: 'user' });
    expect(res.body).not.toHaveProperty('password_hash');
    expect(res.headers['set-cookie'][0]).toMatch(/^bookia_session=.+HttpOnly/);

    const stored = await User.findOne({ email: VALID.email }).select('+password_hash');
    expect(stored.password_hash).toMatch(/^\$2[aby]\$/);
    expect(Number(stored.password_hash.split('$')[2])).toBeGreaterThanOrEqual(10);
    expect(stored.password_hash).not.toContain(VALID.password);

    const cookie = res.headers['set-cookie'][0].split(';')[0];
    const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(me.body.role).toBe('user');
  });

  it('rechaza un correo ya registrado aunque cambien las mayúsculas', async () => {
    await request(app).post('/api/auth/register').send(VALID);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...VALID, email: 'LECTORA@Prueba.dev' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it.each(['abcdefgh', '1234567', '12345678'])('rechaza la contraseña %s', async (password) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...VALID, password });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({
      field: 'password',
      message: 'La contraseña debe tener al menos 8 caracteres, con letras y números',
    });
  });

  it('no acepta un rol enviado por el cliente', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...VALID, role: 'admin' });
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it('exige nombre y un correo válido', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: ' ', email: 'no-es-correo', password: VALID.password });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map(({ field }) => field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email']));
  });
});
