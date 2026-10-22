// Perfil propio: nombre visible y contraseña (FR-006, US1 escenarios 4 a 6; T012)
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog } from '../../src/models/AuditLog.js';
import { User } from '../../src/models/User.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { PASSWORD, createReader, createStoreAccount, loginAs } from '../helpers/factories.js';

const app = createApp();
const NEW_PASSWORD = 'NuevaClave2026';
const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('PATCH /api/me', () => {
  it('cambia el nombre visible de la cuenta de la sesión', async () => {
    const reader = await createReader();
    const other = await createReader();
    const cookie = await loginAs(app, reader);
    const res = await request(app)
      .patch('/api/me')
      .set('Cookie', cookie)
      .send({ name: '  Nombre Nuevo ' });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Nombre Nuevo');
    expect((await User.findById(other._id)).name).toBe(other.name);
  });

  it('no acepta campos ajenos al perfil ni un nombre vacío', async () => {
    const cookie = await loginAs(app, await createReader());
    for (const body of [{ name: '' }, { name: 'X', role: 'admin' }, { name: 'X', id: 'otro' }]) {
      expect((await request(app).patch('/api/me').set('Cookie', cookie).send(body)).status).toBe(
        400,
      );
    }
  });

  it('también funciona para una cuenta de librería', async () => {
    const cookie = await loginAs(app, await createStoreAccount());
    const res = await request(app).patch('/api/me').set('Cookie', cookie).send({ name: 'Libros' });
    expect(res.status).toBe(200);
  });
});

describe('POST /api/me/password', () => {
  it('con la contraseña actual errónea responde 400 en su campo y mantiene la sesión', async () => {
    const reader = await createReader();
    const cookie = await loginAs(app, reader);
    const res = await request(app)
      .post('/api/me/password')
      .set('Cookie', cookie)
      .send({ current_password: 'Incorrecta1', new_password: NEW_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PASSWORD');
    expect(res.body.error.details[0].field).toBe('current_password');
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
  });

  it('aplica la política a la contraseña nueva', async () => {
    const cookie = await loginAs(app, await createReader());
    const res = await request(app)
      .post('/api/me/password')
      .set('Cookie', cookie)
      .send({ current_password: PASSWORD, new_password: 'corta1' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('new_password');
  });

  it('cambia la contraseña, invalida las demás sesiones y lo audita sin secretos', async () => {
    const reader = await createReader();
    const otherSession = await loginAs(app, reader);
    const thisSession = await loginAs(app, reader);

    const res = await request(app)
      .post('/api/me/password')
      .set('Cookie', thisSession)
      .send({ current_password: PASSWORD, new_password: NEW_PASSWORD });
    expect(res.status).toBe(204);

    const renewed = cookieOf(res);
    expect((await request(app).get('/api/auth/me').set('Cookie', renewed)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', otherSession)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Cookie', thisSession)).status).toBe(401);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: reader.email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);

    const entries = await AuditLog.find({ action: 'password_change' }).lean();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ entity_type: 'user', before: null, after: null });
    expect(String(entries[0].user_id)).toBe(String(reader._id));
    expect(JSON.stringify(entries[0])).not.toMatch(/password_hash|token_version|NuevaClave/);
  });
});
