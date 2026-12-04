// Verificación del correo y acciones que la exigen (V3 T025; FR-012 y FR-013)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AccountToken, OutboundMessage, User } from '../../src/models/index.js';
import { sentMails } from '../../src/services/mail/mailService.js';
import { sendDueMessages } from '../../src/services/outboundService.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createReader, loginAs } from '../helpers/factories.js';

const app = createApp();
const ID = '0123456789abcdef01234567';
const ACCOUNT = { name: 'Ana', email: 'ana@prueba.dev', password: 'Password123' };
const cookieOf = (res) => res.headers['set-cookie'].map((value) => value.split(';')[0]).join('; ');
const verify = (token) => request(app).post(`/api/auth/emailVerification/${token}`);
const resend = (cookie) => request(app).post('/api/me/emailVerification').set('Cookie', cookie);
const me = (cookie) => request(app).get('/api/auth/me').set('Cookie', cookie);

async function register() {
  const res = await request(app).post('/api/auth/register').send(ACCOUNT);
  await sendDueMessages();
  return { res, cookie: cookieOf(res), token: lastToken() };
}
const lastToken = () => sentMails.at(-1).text.match(/\/verifyEmail\/([\w-]+)/)[1];

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  sentMails.splice(0);
});
afterAll(stopDb);

it('al registrarse llega el correo y el enlace confirma la cuenta, con 24 horas de plazo', async () => {
  const { res, cookie, token } = await register();
  expect(res.status).toBe(201);
  expect(res.body.email_verified).toBe(false);
  expect(sentMails[0].to).toBe(ACCOUNT.email);
  const { expires_at } = await AccountToken.findOne();
  expect(expires_at - Date.now()).toBeGreaterThan(23.9 * 60 * 60 * 1000);

  expect((await verify(token)).body).toEqual({ email_verified: true });
  expect((await me(cookie)).body.email_verified).toBe(true);
  // Abrirlo otra vez no asusta con un error
  expect((await verify(token)).status).toBe(200);
});

it('dos peticiones a la vez con el mismo enlace: las dos responden que está confirmado', async () => {
  const { token } = await register();
  const statuses = (await Promise.all([verify(token), verify(token)])).map(({ status }) => status);
  expect(statuses).toEqual([200, 200]);
});

it('un enlace inventado o caducado se rechaza', async () => {
  const { token } = await register();
  expect((await verify('inventado')).status).toBe(410);
  await AccountToken.updateMany({}, { expires_at: new Date(Date.now() - 1) });
  expect((await verify(token)).body.error.code).toBe('TOKEN_INVALID');
  expect((await User.findOne()).email_verified_at).toBeNull();
});

it('se puede reenviar, con límite, y el nuevo enlace anula el anterior', async () => {
  const { cookie, token } = await register();
  expect((await resend(cookie)).status).toBe(202);
  await sendDueMessages();
  expect(lastToken()).not.toBe(token);
  expect((await verify(token)).status).toBe(410);
  expect((await resend(cookie)).status).toBe(202);
  expect((await resend(cookie)).status).toBe(429);
  await sendDueMessages();
  await verify(lastToken());
  expect((await resend(cookie)).body.error.code).toBe('ALREADY_VERIFIED');
});

it('un correo de verificación en cola no se envía si la cuenta ya está confirmada', async () => {
  const reader = await createReader();
  await OutboundMessage.create({
    channel: 'email',
    user_id: reader._id,
    kind: 'email_verification',
  });
  await sendDueMessages();
  expect(sentMails).toEqual([]);
});

describe('sin confirmar el correo', () => {
  const GUARDED = [
    ['post', '/api/reservations'],
    ['post', `/api/books/${ID}/reviews`],
    ['post', `/api/reviews/${ID}/reports`],
    ['post', '/api/storeApplications'],
  ];

  it.each(GUARDED)('%s %s responde 403 EMAIL_NOT_VERIFIED', async (method, path) => {
    const pending = await loginAs(app, await createReader({ email_verified_at: null }));
    const blocked = await request(app)[method](path).set('Cookie', pending).send({});
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    const verified = await loginAs(app, await createReader());
    expect((await request(app)[method](path).set('Cookie', verified).send({})).status).not.toBe(
      403,
    );
  });

  it('sí puede navegar, guardar favoritos y editar su perfil', async () => {
    const cookie = await loginAs(app, await createReader({ email_verified_at: null }));
    for (const path of ['/api/books', '/api/favorites', '/api/reservations/mine']) {
      expect((await request(app).get(path).set('Cookie', cookie)).status).toBe(200);
    }
    const res = await request(app).patch('/api/me').set('Cookie', cookie).send({ name: 'Otra' });
    expect(res.status).toBe(200);
  });
});
