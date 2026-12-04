// Adaptador de correo y plantillas (V3 T011, research V3-R2). Nunca sale a la red
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRANSPORTS, sendMail, sentMails } from '../../../src/services/mail/mailService.js';
import { appUrl, notificationMail } from '../../../src/services/mail/templates.js';

const MAIL = { to: 'ana@prueba.dev', subject: 'Hola', text: 'texto', html: '<p>html</p>' };

beforeEach(() => sentMails.splice(0));
afterEach(() => vi.unstubAllGlobals());

describe('transportes', () => {
  it('memory guarda el correo', async () => {
    await sendMail(MAIL);
    expect(sentMails).toEqual([MAIL]);
  });

  it('console escribe el texto plano', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    await TRANSPORTS.console(MAIL);
    expect(info.mock.calls[0][0]).toContain('ana@prueba.dev');
    expect(info.mock.calls[0][0]).toContain('texto');
    info.mockRestore();
  });

  it('brevo llama a su API y no repite datos personales en el error', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    await TRANSPORTS.brevo(MAIL);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options.method).toBe('POST');
    expect(options.headers).toHaveProperty('api-key');
    expect(JSON.parse(options.body)).toMatchObject({
      to: [{ email: 'ana@prueba.dev' }],
      subject: 'Hola',
      textContent: 'texto',
      htmlContent: '<p>html</p>',
    });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ code: 'invalid_parameter', message: 'ana@prueba.dev no vale' }),
    });
    await expect(TRANSPORTS.brevo(MAIL)).rejects.toThrow(
      /^Brevo respondió 400 \(invalid_parameter\)$/,
    );
    fetchMock.mockResolvedValueOnce({ ok: false, status: 502, json: () => Promise.reject() });
    await expect(TRANSPORTS.brevo(MAIL)).rejects.toThrow(/^Brevo respondió 502$/);
  });
});

describe('plantilla de un aviso', () => {
  const notification = {
    type: 'reservation_accepted',
    message: 'La Esquina aceptó tu reserva de «<b>Aura</b> & "otros"».',
    link: '/me/reservations',
  };

  it('lleva asunto, texto, enlace y cómo dejar de recibirlos', () => {
    const mail = notificationMail({ name: 'Ana', notification });
    expect(mail.subject).toBe('Aceptaron tu reserva · Bookia');
    expect(mail.text).toContain('Hola, Ana:');
    expect(mail.text).toContain(notification.message);
    expect(mail.text).toContain('https://bookia.test/me/reservations');
    expect(mail.text).toContain('sección «Avisos»');
  });

  it('escapa en el HTML lo que viene de los datos', () => {
    const { html } = notificationMail({ name: '<script>alert(1)</script>', notification });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Aura</b>');
    expect(html).toContain('&lt;b&gt;Aura&lt;/b&gt; &amp; &quot;otros&quot;');
  });

  it('sin enlace lleva a las notificaciones', () => {
    const { text } = notificationMail({ name: 'Ana', notification: { type: 'x', message: 'm' } });
    expect(text).toContain(appUrl('/notifications'));
  });
});
