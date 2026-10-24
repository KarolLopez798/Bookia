// Revisión de precios altos de las librerías (T111): altas y subidas de ofertas de más de
// $3,000.00 y precio de referencia de un libro propuesto; cola, decisión, auditoría y avisos
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Book, Notification, PriceReview, StoreBook } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createAuthor,
  createBook,
  createGenre,
  createOffer,
  createReader,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let owner;
let storeCookie;
let adminCookie;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  owner = await createStoreOwner({ store: { name: 'La Esquina' } });
  storeCookie = await loginAs(app, owner.user);
  adminCookie = await loginAs(app, await createAdmin());
  book = await createBook({ title: 'Pedro Páramo' });
});
afterAll(stopDb);

const asStore = (method, path) =>
  request(app)[method](`/api/myStore${path}`).set('Cookie', storeCookie);
const asAdmin = (method, path) =>
  request(app)[method](`/api/priceReviews${path}`).set('Cookie', adminCookie);
const addOffer = (price) =>
  asStore('post', '/books').send({ book_id: String(book._id), stock: 2, store_price_cents: price });
const setPrice = (price) =>
  asStore('patch', `/books/${book._id}`).send({ store_price_cents: price });
const offersOf = async () => (await request(app).get(`/api/books/${book._id}`)).body.offers;
const pendingReviews = () => asAdmin('get', '').query({ status: 'pending' });
const noticesOf = () =>
  Notification.find({ user_id: owner.user._id }).sort({ created_at: 1 }).lean();

describe('alta de una oferta con un precio alto', () => {
  it('$3,000.00 justos se publica sin revisión', async () => {
    const res = await addOffer(300_000);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ is_listed: true, pending_price_cents: null });
    expect(await PriceReview.countDocuments()).toBe(0);
    expect(await offersOf()).toHaveLength(1);
  });

  it('por encima queda oculta y sin reservas hasta que el administrador la aprueba', async () => {
    const res = await addOffer(350_000);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ is_listed: false, pending_price_cents: 350_000 });
    expect(await offersOf()).toHaveLength(0);
    expect((await Book.findById(book._id).lean()).offer_prices).toEqual([]);

    const reader = await createReader();
    const reservation = await request(app)
      .post('/api/reservations')
      .set('Cookie', await loginAs(app, reader))
      .send({ book_id: String(book._id), store_id: String(owner.store._id) });
    expect(reservation.status).toBe(404);

    const queue = await pendingReviews();
    expect(queue.body.items).toEqual([
      expect.objectContaining({
        kind: 'offer',
        status: 'pending',
        store: { id: String(owner.store._id), name: 'La Esquina' },
        book: { id: String(book._id), title: 'Pedro Páramo' },
        requested_price_cents: 350_000,
        previous_price_cents: null,
      }),
    ]);

    const approved = await asAdmin('post', `/${queue.body.items[0].id}/approve`);
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe('approved');
    expect(await offersOf()).toEqual([expect.objectContaining({ price_cents: 350_000 })]);
    const offer = await StoreBook.findOne({ book_id: book._id }).lean();
    expect(offer).toMatchObject({ is_listed: true, pending_price_cents: null });
    const [notice] = await noticesOf();
    expect(notice).toMatchObject({ type: 'price_review_approved', link: '/store/inventory' });
    expect(notice.message).toContain('$3,500.00');
    expect(await AuditLog.countDocuments({ entity_type: 'price_review', action: 'approve' })).toBe(
      1,
    );
  });

  it('al rechazarla se retira la oferta y la librería recibe el motivo', async () => {
    await addOffer(350_000);
    const [review] = (await pendingReviews()).body.items;
    const rejected = await asAdmin('post', `/${review.id}/reject`).send({
      reason: 'El precio supera mucho al de las demás librerías',
    });
    expect(rejected.status).toBe(200);
    expect(rejected.body).toMatchObject({
      status: 'rejected',
      rejection_reason: 'El precio supera mucho al de las demás librerías',
    });
    expect(await StoreBook.countDocuments()).toBe(0);
    const [notice] = await noticesOf();
    expect(notice.type).toBe('price_review_rejected');
    expect(notice.message).toContain('Motivo: El precio supera mucho al de las demás librerías');
    expect(await AuditLog.countDocuments({ entity_type: 'store_book', action: 'delete' })).toBe(1);
  });

  it('si la librería lo rebaja antes de la decisión, se publica y la revisión desaparece', async () => {
    await addOffer(350_000);
    const res = await setPrice(250_000);
    expect(res.body).toMatchObject({ is_listed: true, pending_price_cents: null });
    expect(await PriceReview.countDocuments()).toBe(0);
    expect(await offersOf()).toEqual([expect.objectContaining({ price_cents: 250_000 })]);
  });
});

describe('subida del precio de una oferta publicada', () => {
  beforeEach(() => createOffer({ store: owner.store, book, price: 200_000 }));

  it('mantiene el precio anterior a la vista hasta la decisión', async () => {
    const res = await setPrice(400_000);
    expect(res.body).toMatchObject({
      is_listed: true,
      store_price_cents: 200_000,
      pending_price_cents: 400_000,
    });
    expect(await offersOf()).toEqual([expect.objectContaining({ price_cents: 200_000 })]);
    const [review] = (await pendingReviews()).body.items;
    expect(review).toMatchObject({ requested_price_cents: 400_000, previous_price_cents: 200_000 });

    // Un segundo cambio actualiza la misma revisión en lugar de abrir otra
    await setPrice(450_000);
    expect(await PriceReview.countDocuments({ status: 'pending' })).toBe(1);
    expect((await PriceReview.findOne().lean()).requested_price_cents).toBe(450_000);

    await asAdmin('post', `/${review.id}/reject`).send({ reason: 'Sin justificación' });
    expect(await offersOf()).toEqual([expect.objectContaining({ price_cents: 200_000 })]);
    expect(await StoreBook.findOne().lean()).toMatchObject({
      store_price_cents: 200_000,
      pending_price_cents: null,
    });
  });

  it('una bajada de un precio ya aprobado no se revisa', async () => {
    await setPrice(400_000);
    const [review] = (await pendingReviews()).body.items;
    await asAdmin('post', `/${review.id}/approve`);
    const lowered = await setPrice(350_000);
    expect(lowered.body).toMatchObject({ store_price_cents: 350_000, pending_price_cents: null });
    expect(await PriceReview.countDocuments({ status: 'pending' })).toBe(0);
  });

  it('retirar la oferta retira su revisión pendiente', async () => {
    await setPrice(400_000);
    expect((await asStore('delete', `/books/${book._id}`)).status).toBe(204);
    expect(await PriceReview.countDocuments()).toBe(0);
  });
});

describe('precio de referencia de un libro propuesto por una librería', () => {
  const propose = async (price, cookie = storeCookie) => {
    const [genre, author] = await Promise.all([createGenre(), createAuthor('Juan Rulfo')]);
    return request(app)
      .post('/api/books')
      .set('Cookie', cookie)
      .send({
        title: 'El llano en llamas',
        author_ids: [String(author._id)],
        genre_id: String(genre._id),
        price_cents: price,
      });
  };

  it('se publica sin precio y lo recibe al aprobarse', async () => {
    const created = await propose(500_000);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ price_cents: null, pending_price_cents: 500_000 });
    const [review] = (await pendingReviews()).body.items;
    expect(review).toMatchObject({ kind: 'reference', requested_price_cents: 500_000 });

    await asAdmin('post', `/${review.id}/approve`);
    expect((await Book.findById(created.body.id).lean()).price_cents).toBe(500_000);
    const [notice] = await noticesOf();
    expect(notice).toMatchObject({
      type: 'price_review_approved',
      link: `/books/${created.body.id}`,
    });
  });

  it('el administrador fija precios altos sin revisión', async () => {
    const created = await propose(500_000, adminCookie);
    expect(created.body).toMatchObject({ price_cents: 500_000, pending_price_cents: null });
    expect(await PriceReview.countDocuments()).toBe(0);
  });

  it('borrar el libro borra sus revisiones', async () => {
    const created = await propose(500_000);
    const res = await request(app)
      .delete(`/api/books/${created.body.id}`)
      .set('Cookie', adminCookie);
    expect(res.status).toBe(204);
    expect(await PriceReview.countDocuments()).toBe(0);
  });
});

describe('decisiones del administrador', () => {
  it('solo el administrador ve y decide la cola', async () => {
    await addOffer(350_000);
    const reader = await createReader();
    const forbidden = [
      request(app).get('/api/priceReviews').set('Cookie', storeCookie),
      request(app)
        .get('/api/priceReviews')
        .set('Cookie', await loginAs(app, reader)),
    ];
    for (const res of await Promise.all(forbidden)) expect(res.status).toBe(403);
    expect((await request(app).get('/api/priceReviews')).status).toBe(401);
  });

  it('una revisión ya decidida responde 409 y el motivo es obligatorio', async () => {
    await addOffer(350_000);
    const [review] = (await pendingReviews()).body.items;
    expect((await asAdmin('post', `/${review.id}/reject`).send({ reason: ' ' })).status).toBe(400);
    expect(
      (await asAdmin('post', `/${review.id}/reject`).send({ reason: 'x'.repeat(201) })).status,
    ).toBe(400);
    await asAdmin('post', `/${review.id}/approve`);
    const again = await asAdmin('post', `/${review.id}/reject`).send({ reason: 'Tarde' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REVIEW_DECIDED');
    expect((await asAdmin('post', '/0123456789abcdef01234567/approve')).status).toBe(404);
  });

  it('el aviso de rechazo cabe entero con un título largo y el motivo más largo', async () => {
    await Book.updateOne({ _id: book._id }, { $set: { title: 'T'.repeat(300) } });
    await addOffer(1_000_000);
    const [review] = (await pendingReviews()).body.items;
    const reason = 'm'.repeat(200);
    await asAdmin('post', `/${review.id}/reject`).send({ reason });
    const [notice] = await noticesOf();
    expect(notice.message.endsWith(reason)).toBe(true);
    expect(notice.message.length).toBeLessThanOrEqual(300);
  });
});
