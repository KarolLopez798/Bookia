// Recuperación de la contraseña (V3 T024; FR-010, FR-011 y FR-014)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { AccountToken, AuditLog, OutboundMessage, User } from '../../src/models/index.js';
import { sentMails } from '../../src/services/mail/mailService.js';
import { sendDueMessages } from '../../src/services/outboundService.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createReader, loginAs } from '../helpers/factories.js';

const app = createApp();
const NEW_PASSWORD = 'Nueva12345';
let reader;

const ask = (email) => request(app).post('/api/auth/passwordReset').send({ email });
const reset = (token, password = NEW_PASSWORD) =>
  request(app).post(`/api/auth/passwordReset/${token}`).send({ password });
const queued = () => OutboundMessage.countDocuments({ kind: 'password_reset' });

/** Pide el enlace, envía la cola y devuelve el token del último correo. */
async function getToken(email = reader.email) {
  const before = await queued();
  await ask(email);
  await vi.waitFor(async () => expect(await queued()).toBe(before + 1));
  await sendDueMessages();
  return sentMails.at(-1).text.match(/\/resetPassword\/([\w-]+)/)[1];
}

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  sentMails.splice(0);
  reader = await createReader({ email: 'ana@prueba.dev' });
});
afterAll(stopDb);

describe('pedir el enlace', () => {
  it('responde lo mismo con una cuenta, sin ella y con una desactivada', async () => {
    await createReader({ email: 'apagada@prueba.dev', status: 'disabled' });
    const responses = [];
    for (const email of ['ANA@prueba.dev', 'nadie@prueba.dev', 'apagada@prueba.dev']) {
      const { status, body } = await ask(email);
      responses.push({ status, body });
    }
    expect(responses[0].status).toBe(202);
    expect(responses[1]).toEqual(responses[0]);
    expect(responses[2]).toEqual(responses[0]);
    await vi.waitFor(async () => expect(await queued()).toBe(1));
    await sendDueMessages();
    expect(sentMails.map(({ to }) => to)).toEqual(['ana@prueba.dev']);
  });

  it('como mucho 3 por hora y cuenta, sin decirlo', async () => {
    for (let n = 1; n <= 3; n += 1) await getToken();
    expect((await ask(reader.email)).status).toBe(202);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await queued()).toBe(3);
  });

  it('ni la cola ni los enlaces guardados contienen el token', async () => {
    const token = await getToken();
    const stored = JSON.stringify([await OutboundMessage.find(), await AccountToken.find()]);
    expect(stored).not.toContain(token);
  });
});

describe('usar el enlace', () => {
  it('cambia la contraseña, cierra sesiones, quita el bloqueo y confirma el correo', async () => {
    const cookie = await loginAs(app, reader);
    await User.updateOne(
      { _id: reader._id },
      {
        email_verified_at: null,
        failed_login_count: 2,
        locked_until: new Date(Date.now() + 600000),
      },
    );
    const token = await getToken();
    expect((await request(app).get(`/api/auth/passwordReset/${token}`)).body).toEqual({
      valid: true,
    });
    expect((await reset(token)).status).toBe(204);

    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
    await expect(loginAs(app, reader)).rejects.toThrow('401');
    const me = await request(app)
      .get('/api/auth/me')
      .set('Cookie', await loginAs(app, reader, NEW_PASSWORD));
    expect(me.body.email_verified).toBe(true);
    expect(await AuditLog.countDocuments({ action: 'password_change' })).toBe(1);
  });

  it('sirve una sola vez, también con dos usos a la vez', async () => {
    const token = await getToken();
    const statuses = (await Promise.all([reset(token), reset(token, 'Otra12345')])).map(
      ({ status }) => status,
    );
    expect(statuses.sort()).toEqual([204, 410]);
    const again = await reset(token);
    expect(again.status).toBe(410);
    expect(again.body.error.code).toBe('TOKEN_INVALID');
  });

  it('caduca a la hora y pedir otro anula el anterior', async () => {
    const first = await getToken();
    const second = await getToken();
    expect((await reset(first)).status).toBe(410);
    const { expires_at } = await AccountToken.findOne({ used_at: null });
    expect(expires_at - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000);
    await AccountToken.updateMany({}, { expires_at: new Date(Date.now() - 1) });
    expect((await request(app).get(`/api/auth/passwordReset/${second}`)).status).toBe(410);
    expect((await reset(second)).status).toBe(410);
  });

  it('una contraseña débil no gasta el enlace, y una cuenta desactivada no puede usarlo', async () => {
    const token = await getToken();
    expect((await reset(token, 'corta')).status).toBe(400);
    expect((await request(app).get(`/api/auth/passwordReset/${token}`)).status).toBe(200);
    await User.updateOne({ _id: reader._id }, { status: 'disabled' });
    expect((await reset(token)).status).toBe(410);
  });

  it('un enlace de verificación no sirve para cambiar la contraseña', async () => {
    const token = await getToken();
    await AccountToken.updateMany({}, { purpose: 'email_verification' });
    expect((await reset(token)).status).toBe(410);
  });
});
