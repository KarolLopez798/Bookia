// Tabla de autorización por rol de todas las rutas protegidas (FR-002, SC-004; T003 y T097)
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createAdmin, createReader, createStoreOwner, loginAs } from '../helpers/factories.js';

const app = createApp();
const ID = '0123456789abcdef01234567';
const ROLES = ['user', 'store', 'admin'];

// Acceso de cada ruta según contracts/rest-api.md (V2): roles que NO reciben 403
const ACCESS = {
  lector: ['user'],
  libreria: ['store'],
  libreriaAdmin: ['store', 'admin'],
  lectorLibreria: ['user', 'store'],
  cuenta: ['user', 'store', 'admin'],
  admin: ['admin'],
};

const ROUTES = [
  ['get', '/api/auth/me', 'cuenta'],
  ['patch', '/api/me', 'cuenta'],
  ['post', '/api/me/password', 'cuenta'],
  ['post', '/api/books', 'libreriaAdmin'],
  ['get', '/api/books/duplicates?title=x', 'libreriaAdmin'],
  ['patch', `/api/books/${ID}`, 'admin'],
  ['get', `/api/books/${ID}/deletionImpact`, 'admin'],
  ['delete', `/api/books/${ID}`, 'admin'],
  ['post', '/api/authors', 'admin'],
  ['patch', `/api/authors/${ID}`, 'admin'],
  ['delete', `/api/authors/${ID}`, 'admin'],
  ['post', '/api/publishers', 'admin'],
  ['patch', `/api/publishers/${ID}`, 'admin'],
  ['delete', `/api/publishers/${ID}`, 'admin'],
  ['get', '/api/stores', 'admin'],
  ['get', `/api/stores/${ID}`, 'admin'],
  ['post', `/api/stores/${ID}/assignOwner`, 'admin'],
  ['get', `/api/stores/${ID}/deletionImpact`, 'admin'],
  ['delete', `/api/stores/${ID}`, 'admin'],
  ['post', `/api/stores/${ID}/suspend`, 'admin'],
  ['post', `/api/stores/${ID}/activate`, 'admin'],
  ['get', '/api/myStore', 'libreria'],
  ['patch', '/api/myStore', 'libreria'],
  ['get', '/api/myStore/books', 'libreria'],
  ['post', '/api/myStore/books', 'libreria'],
  ['patch', `/api/myStore/books/${ID}`, 'libreria'],
  ['delete', `/api/myStore/books/${ID}`, 'libreria'],
  ['get', '/api/myStore/reservations', 'libreria'],
  ['post', `/api/myStore/reservations/${ID}/accept`, 'libreria'],
  ['post', `/api/myStore/reservations/${ID}/reject`, 'libreria'],
  ['post', `/api/myStore/reservations/${ID}/cancel`, 'libreria'],
  ['post', `/api/myStore/reservations/${ID}/pickup`, 'libreria'],
  ['post', '/api/reservations', 'lector'],
  ['get', '/api/reservations/mine', 'lector'],
  ['post', `/api/reservations/${ID}/cancel`, 'lector'],
  ['get', '/api/notifications', 'cuenta'],
  ['get', '/api/notifications/unreadCount', 'cuenta'],
  ['post', `/api/notifications/${ID}/read`, 'cuenta'],
  ['post', '/api/notifications/readAll', 'cuenta'],
  ['post', '/api/storeApplications', 'lector'],
  ['get', '/api/storeApplications/mine', 'lectorLibreria'],
  ['get', '/api/storeApplications', 'admin'],
  ['post', `/api/storeApplications/${ID}/approve`, 'admin'],
  ['post', `/api/storeApplications/${ID}/reject`, 'admin'],
  // M5: favoritos, reseñas y reportes del lector
  ['get', '/api/favorites', 'lector'],
  ['put', `/api/favorites/${ID}`, 'lector'],
  ['delete', `/api/favorites/${ID}`, 'lector'],
  ['post', `/api/books/${ID}/reviews`, 'lector'],
  ['get', '/api/reviews/mine', 'lector'],
  ['patch', `/api/reviews/${ID}`, 'lector'],
  ['delete', `/api/reviews/${ID}`, 'lector'],
  ['post', `/api/reviews/${ID}/reports`, 'lector'],
  // Fase 7b: revisión de precios altos
  ['get', '/api/priceReviews', 'admin'],
  ['post', `/api/priceReviews/${ID}/approve`, 'admin'],
  ['post', `/api/priceReviews/${ID}/reject`, 'admin'],
  // M6: moderación, paneles y registro de acciones (los rankings son públicos)
  ['get', '/api/reviewReports', 'admin'],
  ['post', `/api/reviewReports/${ID}/dismiss`, 'admin'],
  ['post', `/api/reviews/${ID}/moderation`, 'admin'],
  ['get', '/api/admin/reviewStats', 'admin'],
  ['get', '/api/auditLogs', 'admin'],
  ['post', '/api/me/emailVerification', 'cuenta'],
  // V3: canales de aviso
  ['get', '/api/me/notificationSettings', 'cuenta'],
  ['patch', '/api/me/notificationSettings', 'cuenta'],
  ['post', '/api/me/pushSubscriptions', 'cuenta'],
  ['post', '/api/me/pushSubscriptions/unsubscribe', 'cuenta'],
  ['delete', `/api/me/pushSubscriptions/${ID}`, 'cuenta'],
  ['post', '/api/covers', 'libreriaAdmin'],
  // V3: gestión de usuarios
  ['get', '/api/admin/users', 'admin'],
  ['get', `/api/admin/users/${ID}/deactivationImpact`, 'admin'],
  ['post', `/api/admin/users/${ID}/deactivate`, 'admin'],
  ['post', `/api/admin/users/${ID}/reactivate`, 'admin'],
  ['post', `/api/admin/users/${ID}/grantAdmin`, 'admin'],
  ['post', `/api/admin/users/${ID}/revokeAdmin`, 'admin'],
  // V3: reseñas eliminadas
  ['get', '/api/admin/reviews/removed', 'admin'],
  ['post', `/api/admin/reviews/${ID}/restore`, 'admin'],
  ['post', `/api/reviews/${ID}/recover`, 'lector'],
];

// Rutas públicas: sin sesión nunca responden 401 ni 403 (un id inexistente da 404)
const PUBLIC_ROUTES = [
  ['get', '/api/config'],
  ['get', '/api/genres'],
  ['get', '/api/books'],
  ['get', `/api/books/${ID}`],
  ['get', `/api/books/${ID}/reviews`],
  ['get', '/api/authors'],
  ['get', `/api/authors/${ID}`],
  ['get', '/api/publishers'],
  ['get', `/api/publishers/${ID}`],
  ['get', `/api/covers/${ID}`],
  ['get', '/api/rankings/popular'],
  ['get', '/api/rankings/topRated'],
  ['post', '/api/auth/logout'],
  ['post', '/api/auth/passwordReset'],
  ['get', '/api/auth/passwordReset/x'],
  ['post', '/api/auth/passwordReset/x'],
  ['post', '/api/auth/emailVerification/x'],
];

const cookies = {};

beforeAll(async () => {
  await startDb();
  await clearDb();
  cookies.user = await loginAs(app, await createReader());
  cookies.store = await loginAs(app, (await createStoreOwner()).user);
  cookies.admin = await loginAs(app, await createAdmin());
});
afterAll(stopDb);

describe('autorización por rol', () => {
  it.each(ROUTES)('%s %s (%s)', async (method, path, access) => {
    const anonymous = await request(app)[method](path).send({});
    expect(anonymous.status).toBe(401);
    for (const role of ROLES) {
      const res = await request(app)[method](path).set('Cookie', cookies[role]).send({});
      if (ACCESS[access].includes(role)) expect(res.status).not.toBe(403);
      else expect(res.status).toBe(403);
    }
  });
});

describe('rutas públicas', () => {
  it.each(PUBLIC_ROUTES)('%s %s', async (method, path) => {
    const res = await request(app)[method](path).send({});
    expect([401, 403]).not.toContain(res.status);
  });
});

describe('versión de sesión', () => {
  it('un token con una versión antigua responde 401 y borra la cookie', async () => {
    const reader = await createReader();
    const cookie = await loginAs(app, reader);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
    await User.updateOne({ _id: reader._id }, { $inc: { token_version: 1 } });
    const res = await request(app).get('/api/auth/me').set('Cookie', cookie);
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie'][0]).toMatch(/bookia_session=;/);
  });
});

/** Recorre la pila de Express y devuelve cada ruta con los middlewares que la preceden. */
function collectRoutes(stack, inherited = [], prefix = '') {
  const routes = [];
  let chain = [...inherited];
  for (const layer of stack) {
    if (layer.route) {
      const names = [...chain, ...layer.route.stack.map((handler) => handler.name)];
      routes.push({ path: prefix + layer.route.path, names });
    } else if (layer.handle?.stack) {
      routes.push(...collectRoutes(layer.handle.stack, chain, prefix));
    } else {
      chain = [...chain, layer.name];
    }
  }
  return routes;
}

describe('estructura de las rutas', () => {
  it('toda ruta con authenticate lleva requireRole (principio II)', () => {
    const routes = collectRoutes(app.router.stack);
    expect(routes.length).toBeGreaterThan(20);
    const unguarded = routes.filter(
      ({ names }) => names.includes('authenticate') && !names.includes('checkRole'),
    );
    expect(unguarded).toEqual([]);
  });
});
