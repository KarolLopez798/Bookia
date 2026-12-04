// Firma VAPID de los avisos push (RFC 8292, research V3-R4) solo con node:crypto: `web-push` es
// MPL-2.0 y la constitución no la admite. Las claves viajan en base64url, como las pide el navegador
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';

const TOKEN_TTL_SECONDS = 12 * 60 * 60;
const PUBLIC_KEY_BYTES = 65;
const PRIVATE_KEY_BYTES = 32;

const toBase64Url = (value) => Buffer.from(value).toString('base64url');

/** Par de claves nuevo: la pública es el punto sin comprimir (65 bytes) y la privada, 32 bytes. */
export function generateVapidKeys() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y, d } = privateKey.export({ format: 'jwk' });
  const point = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(x, 'base64url'),
    Buffer.from(y, 'base64url'),
  ]);
  return { publicKey: toBase64Url(point), privateKey: d };
}

export function isVapidPublicKey(value) {
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === PUBLIC_KEY_BYTES && bytes[0] === 4;
}

export const isVapidPrivateKey = (value) =>
  Buffer.from(value, 'base64url').length === PRIVATE_KEY_BYTES;

function importPrivateKey({ publicKey, privateKey }) {
  const point = Buffer.from(publicKey, 'base64url');
  return createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: toBase64Url(point.subarray(1, 33)),
      y: toBase64Url(point.subarray(33)),
      d: privateKey,
    },
  });
}

/** Cabecera Authorization para un servicio push: un JWT ES256 válido solo para su origen. */
export function vapidAuthorization(endpoint, { publicKey, privateKey, subject }, now = Date.now()) {
  const header = toBase64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = toBase64Url(
    JSON.stringify({
      aud: new URL(endpoint).origin,
      exp: Math.floor(now / 1000) + TOKEN_TTL_SECONDS,
      sub: subject,
    }),
  );
  const unsigned = `${header}.${claims}`;
  const signature = sign('sha256', Buffer.from(unsigned), {
    key: importPrivateKey({ publicKey, privateKey }),
    dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${publicKey}`;
}
