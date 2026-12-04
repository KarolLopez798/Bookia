// Cola de avisos externos (V3 T013; FR-006 a FR-009, research V3-R3)
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { startOutboundJob } from '../../src/jobs/sendOutboundMessages.js';
import { Notification, OutboundMessage, PushSubscription, User } from '../../src/models/index.js';
import { TRANSPORTS, sentMails } from '../../src/services/mail/mailService.js';
import { notify } from '../../src/services/notificationService.js';
import { RETRY_DELAYS_MS, sendDueMessages, sendNext } from '../../src/services/outboundService.js';
import { runInTransaction } from '../../src/services/transaction.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createBook,
  createOffer,
  createReader,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const NOTICE = { type: 'reservation_accepted', message: 'Aceptada', link: '/me/reservations' };
let fetchMock;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  sentMails.splice(0);
  fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(stopDb);

const subscribe = (user, endpoint = ENDPOINT) =>
  PushSubscription.create({ user_id: user._id, endpoint });
const channels = async () =>
  (await OutboundMessage.find().sort({ channel: 1 }).lean()).map(({ channel }) => channel);

describe('encolar', () => {
  it('un envío por cada canal activo del destinatario', async () => {
    const reader = await createReader();
    await subscribe(reader);
    await subscribe(reader, `${ENDPOINT}2`);
    await notify(reader._id, NOTICE);
    expect(await channels()).toEqual(['email', 'push', 'push']);
  });

  it('sin correo activado solo queda push, y una cuenta desactivada no recibe nada', async () => {
    const quiet = await createReader({ notify_email: false });
    await subscribe(quiet);
    const disabled = await createReader({ status: 'disabled' });
    await notify([quiet._id, disabled._id], NOTICE);
    expect(await channels()).toEqual(['push']);
    expect(await Notification.countDocuments()).toBe(2);
  });

  it('un correo sin confirmar no recibe avisos', async () => {
    const unverified = await createReader({ email_verified_at: null });
    await notify(unverified._id, NOTICE);
    expect(await channels()).toEqual([]);
  });

  it('si la operación se revierte, no queda ningún envío', async () => {
    const reader = await createReader();
    const operation = runInTransaction(async (session) => {
      await notify(reader._id, NOTICE, session);
      throw new Error('revertida');
    });
    await expect(operation).rejects.toThrow('revertida');
    expect(await OutboundMessage.countDocuments()).toBe(0);
  });
});

describe('enviar', () => {
  it('manda el correo con el texto del aviso y el push sin contenido', async () => {
    const reader = await createReader({ name: 'Ana', email: 'ana@prueba.dev' });
    await subscribe(reader);
    await notify(reader._id, NOTICE);
    expect(await sendDueMessages()).toBe(2);
    expect(sentMails).toHaveLength(1);
    expect(sentMails[0]).toMatchObject({ to: 'ana@prueba.dev' });
    expect(sentMails[0].text).toContain('Aceptada');
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(options.body).toBeUndefined();
    expect(options.headers.Authorization).toMatch(/^vapid t=/);
    expect(await OutboundMessage.countDocuments({ status: 'sent' })).toBe(2);
    expect(await sendDueMessages()).toBe(0);
  });

  it('lo que se apaga después de encolar ya no se envía', async () => {
    const reader = await createReader();
    await subscribe(reader);
    await notify(reader._id, NOTICE);
    await User.updateOne({ _id: reader._id }, { notify_email: false });
    await PushSubscription.deleteMany({});
    await sendDueMessages();
    expect(sentMails).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await OutboundMessage.countDocuments({ status: 'skipped' })).toBe(2);
  });

  it.each([404, 410])('un %i del servicio push borra la suscripción', async (status) => {
    const reader = await createReader({ notify_email: false });
    await subscribe(reader);
    await notify(reader._id, NOTICE);
    fetchMock.mockResolvedValue({ ok: false, status });
    expect(await sendNext()).toBe('skipped');
    expect(await PushSubscription.countDocuments()).toBe(0);
  });

  it('reintenta a 1, 5, 15 y 60 minutos y se rinde al quinto fallo', async () => {
    const reader = await createReader();
    await notify(reader._id, NOTICE);
    vi.spyOn(TRANSPORTS, 'memory').mockRejectedValue(new Error('Brevo respondió 500'));
    let now = new Date();
    for (const delay of RETRY_DELAYS_MS) {
      expect(await sendNext(now)).toBe('pending');
      expect(await sendNext(new Date(now.getTime() + delay - 1))).toBeNull();
      now = new Date(now.getTime() + delay);
    }
    expect(await sendNext(now)).toBe('failed');
    const message = await OutboundMessage.findOne();
    expect(message).toMatchObject({ attempts: 5, last_error: 'Brevo respondió 500' });
    expect(await sendNext(new Date(now.getTime() + 1e9))).toBeNull();
  });

  it('dos trabajadores a la vez no envían el mismo mensaje', async () => {
    const reader = await createReader();
    await notify(reader._id, NOTICE);
    const results = await Promise.all([sendNext(), sendNext()]);
    expect(results.sort()).toEqual(['sent', null].sort());
    expect(sentMails).toHaveLength(1);
  });

  it('el trabajo periódico envía lo pendiente', async () => {
    const reader = await createReader();
    await notify(reader._id, NOTICE);
    const job = startOutboundJob({ intervalMs: 20 });
    await vi.waitFor(() => expect(sentMails).toHaveLength(1));
    job.stop();
  });
});

it('un fallo del correo no impide reservar, y la librería conserva el aviso interno', async () => {
  const app = createApp();
  const { user: owner, store } = await createStoreOwner();
  const book = await createBook();
  await createOffer({ store, book });
  const cookie = await loginAs(app, await createReader());
  vi.spyOn(TRANSPORTS, 'memory').mockRejectedValue(new Error('caído'));
  const res = await request(app)
    .post('/api/reservations')
    .set('Cookie', cookie)
    .send({ book_id: String(book._id), store_id: String(store._id) });
  expect(res.status).toBe(201);
  await sendDueMessages();
  expect(await Notification.countDocuments({ user_id: owner._id })).toBe(1);
  expect(await OutboundMessage.findOne()).toMatchObject({ status: 'pending', attempts: 1 });
});
