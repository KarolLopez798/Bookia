// Firma VAPID de los avisos push (V3 T012, research V3-R4)
import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint } from '../../../src/services/push/pushSender.js';
import {
  generateVapidKeys,
  isVapidPrivateKey,
  isVapidPublicKey,
  vapidAuthorization,
} from '../../../src/services/push/vapid.js';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());

describe('vapidAuthorization', () => {
  it('firma un JWT ES256 para el origen del servicio push, verificable con la clave pública', () => {
    const keys = generateVapidKeys();
    const now = Date.parse('2026-12-02T10:00:00Z');
    const header = vapidAuthorization(ENDPOINT, { ...keys, subject: 'mailto:a@b.mx' }, now);
    const [, token, key] = header.match(/^vapid t=([^,]+), k=(.+)$/);
    expect(key).toBe(keys.publicKey);
    const [head, claims, signature] = token.split('.');
    expect(decode(head)).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(decode(claims)).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: now / 1000 + 12 * 60 * 60,
      sub: 'mailto:a@b.mx',
    });
    const point = Buffer.from(keys.publicKey, 'base64url');
    const publicKey = createPublicKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: point.subarray(1, 33).toString('base64url'),
        y: point.subarray(33).toString('base64url'),
      },
    });
    const bytes = Buffer.from(signature, 'base64url');
    expect(bytes).toHaveLength(64);
    const check = (data) =>
      verify('sha256', Buffer.from(data), { key: publicKey, dsaEncoding: 'ieee-p1363' }, bytes);
    expect(check(`${head}.${claims}`)).toBe(true);
    expect(check(`${head}.${claims}x`)).toBe(false);
  });

  it('reconoce claves con el formato que pide el navegador', () => {
    const keys = generateVapidKeys();
    expect(isVapidPublicKey(keys.publicKey)).toBe(true);
    expect(isVapidPrivateKey(keys.privateKey)).toBe(true);
    expect(isVapidPublicKey(keys.privateKey)).toBe(false);
    expect(isVapidPrivateKey('corta')).toBe(false);
  });
});

describe('isAllowedPushEndpoint', () => {
  it.each([
    ENDPOINT,
    'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/x',
    'https://wns2-par02p.notify.windows.com/w/?token=x',
  ])('admite %s', (url) => expect(isAllowedPushEndpoint(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/x',
    'https://fcm.googleapis.com.malo.mx/x',
    'https://malofcm.googleapis.com/x',
    'https://localhost/x',
    'https://169.254.169.254/latest',
    'https://fcm.googleapis.com:8443/x',
    'https://usuario@fcm.googleapis.com/x',
    'no es una dirección',
  ])('rechaza %s', (url) => expect(isAllowedPushEndpoint(url)).toBe(false));
});
