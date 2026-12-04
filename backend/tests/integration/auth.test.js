// Sesión: login, logout, me y control de acceso por rol
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createAdmin, createUser, loginAs } from '../helpers/factories.js';

const app = createApp();

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

describe('POST /api/auth/login', () => {
  it('pone una cookie httpOnly, secure y sameSite strict', async () => {
    const user = await createUser();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email.toUpperCase(), password: 'Password123' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: 'user',
      email_verified: true,
      store: null,
    });
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^bookia_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });

  it('responde igual a una contraseña errónea y a un correo inexistente', async () => {
    const user = await createUser();
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'otra-cosa1' });
    const missing = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nadie@prueba.dev', password: 'otra-cosa1' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.body).toEqual(missing.body);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rechaza una cuenta desactivada y valida el cuerpo', async () => {
    const user = await createUser({ status: 'disabled' });
    const disabled = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'Password123' });
    expect(disabled.status).toBe(401);
    const invalid = await request(app).post('/api/auth/login').send({ email: 'no-es-correo' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rechaza un JSON mal formado con 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me y logout', () => {
  it('sin cookie responde 401 y con cookie devuelve el usuario sin password_hash', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const user = await createUser();
    const cookie = await loginAs(app, user);
    const res = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('password_hash');
  });

  it('un token manipulado responde 401', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'bookia_session=abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('un usuario desactivado tras iniciar sesión recibe 401 en la siguiente petición', async () => {
    const user = await createUser();
    const cookie = await loginAs(app, user);
    await User.updateOne({ _id: user._id }, { status: 'disabled' });
    const res = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(401);
  });

  it('logout responde 204 y borra la cookie', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/bookia_session=;/);
  });
});

describe('control de acceso', () => {
  it('las rutas de administración devuelven 401 sin sesión y 403 a un usuario normal', async () => {
    const user = await createUser();
    const cookie = await loginAs(app, user);
    for (const [method, path] of [
      ['post', '/api/books'],
      ['post', '/api/authors'],
      ['post', '/api/publishers'],
      ['get', '/api/stores'],
      ['post', '/api/stores'],
    ]) {
      expect((await request(app)[method](path).send({})).status).toBe(401);
      expect((await request(app)[method](path).set('Cookie', cookie).send({})).status).toBe(403);
    }
  });

  it('un administrador sí accede', async () => {
    const admin = await createAdmin();
    const cookie = await loginAs(app, admin);
    const res = await request(app).get('/api/stores').set('Cookie', cookie);
    expect(res.status).toBe(200);
  });

  it('una ruta inexistente responde 404 con el formato de error', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
