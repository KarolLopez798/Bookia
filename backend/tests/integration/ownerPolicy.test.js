// Reglas de propiedad: consultas que olvidan filtrar por dueño (V3 T060; FR-035 y FR-036, SC-011)
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as models from '../../src/models/index.js';
import {
  identifyStore,
  identifyUser,
  openRequestContext,
} from '../../src/security/requestContext.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createOffer,
  createReader,
  createReservation,
  createReview,
  createStoreOwner,
} from '../helpers/factories.js';

const PUBLIC_CATALOG = ['Author', 'Book', 'Genre', 'Publisher'];
const { Favorite, Notification, Reservation, Review, Store, StoreBook, User } = models;
const A = {};
const B = {};

/** Ejecuta `fn` como en una petición de esa cuenta; sin cuenta, anónima. */
const as = (who, fn) =>
  new Promise((resolve, reject) => {
    openRequestContext({}, {}, () => {
      if (who?.user) identifyUser(who.user);
      if (who?.store) identifyStore(who.store);
      Promise.resolve().then(fn).then(resolve, reject);
    });
  });
const readerOf = (side) => ({ user: side.reader });
const storeOf = (side) => ({ user: side.owner, store: side.store });

/** Colecciones privadas del lector y cómo crear un documento suyo. */
const PRIVATE = {
  Favorite: (side) => ({ user_id: side.reader._id, book_id: side.book._id }),
  Notification: (side) => ({
    user_id: side.reader._id,
    type: 'reservation_accepted',
    message: 'Aviso',
  }),
  PushSubscription: (side) => ({
    user_id: side.reader._id,
    endpoint: `https://fcm.googleapis.com/${side.reader._id}`,
  }),
  StoreApplication: (side) => ({
    user_id: side.reader._id,
    store_name: 'Mi librería',
    address: 'Calle 1',
    opening_hours: 'L–V',
    phone: '7760000000',
  }),
  ReviewReport: (side) => ({
    reporter_id: side.reader._id,
    review_id: side.review._id,
    reason: 'spam',
  }),
};
const INTERNAL = {
  AccountToken: (side) => ({
    user_id: side.reader._id,
    purpose: 'password_reset',
    token_hash: String(side.reader._id),
    expires_at: new Date(Date.now() + 1000),
  }),
  OutboundMessage: (side) => ({
    user_id: side.reader._id,
    channel: 'email',
    kind: 'password_reset',
  }),
};

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  for (const side of [A, B]) {
    const { user, store } = await createStoreOwner();
    Object.assign(side, { owner: user, store, reader: await createReader() });
    side.book = await createBook();
    side.offer = await createOffer({ store, book: side.book });
    side.review = await createReview({ reader: side.reader, book: side.book });
    side.reservation = await createReservation({ reader: side.reader, store, book: side.book });
  }
});
afterAll(stopDb);

it('toda colección con dueño tiene regla', () => {
  const without = Object.entries(models)
    .filter(([, model]) => !model.ownerPolicy)
    .map(([name]) => name);
  expect(without.sort()).toEqual(PUBLIC_CATALOG);
});

describe.each(Object.keys(PRIVATE))('%s: solo las propias', (name) => {
  const model = models[name];
  let mine;
  let theirs;
  beforeEach(async () => {
    await model.deleteMany({});
    mine = await model.create(PRIVATE[name](A));
    theirs = await model.create(PRIVATE[name](B));
  });

  it('leer sin filtro devuelve solo lo propio; sin sesión, nada', async () => {
    const own = [String(mine._id)];
    const ids = (docs) => docs.map(({ _id }) => String(_id));
    await as(readerOf(A), async () => {
      expect(ids(await model.find())).toEqual(own);
      expect(ids(await model.aggregate([{ $match: {} }]))).toEqual(own);
      expect((await model.distinct('_id')).map(String)).toEqual(own);
      expect(await model.countDocuments()).toBe(1);
      expect(await model.findById(theirs._id)).toBeNull();
      expect(await model.exists({ _id: theirs._id })).toBeNull();
      await expect(model.estimatedDocumentCount()).rejects.toThrow(/propiedad/);
    });
    await as(null, async () => {
      expect(await model.find()).toEqual([]);
      expect(await model.aggregate([{ $match: {} }])).toEqual([]);
    });
  });

  it('un filtro del código no amplía el permiso, ni cambiando ni borrando', async () => {
    const owner = Object.keys(model.ownerPolicy.owners)[0];
    const foreign = { [owner]: B.reader._id };
    await as(readerOf(A), async () => {
      expect(await model.find(foreign)).toEqual([]);
      expect(await model.find({ $or: [foreign, {}] })).toHaveLength(1);
      const touched = new Date(0);
      const change = { $set: { created_at: touched } };
      expect((await model.updateMany(foreign, change)).matchedCount).toBe(0);
      expect((await model.updateOne({ _id: theirs._id }, change)).matchedCount).toBe(0);
      expect(await model.findOneAndUpdate({ _id: theirs._id }, change)).toBeNull();
      expect(await model.findByIdAndDelete(theirs._id)).toBeNull();
      expect((await model.deleteMany({})).deletedCount).toBe(1);
      await expect(model.bulkWrite([{ deleteMany: { filter: {} } }])).rejects.toThrow(/propiedad/);
    });
    expect((await model.find()).map(({ _id }) => _id)).toEqual([theirs._id]);
  });

  it('no se crea a nombre de otro ni se regala lo propio', async () => {
    await model.deleteMany({});
    const owner = Object.keys(model.ownerPolicy.owners)[0];
    await as(readerOf(A), async () => {
      await expect(model.create(PRIVATE[name](B))).rejects.toThrow(/propiedad/);
      await expect(model.insertMany([PRIVATE[name](B)])).rejects.toThrow(/propiedad/);
      const own = await model.create(PRIVATE[name](A));
      const gift = { $set: { [owner]: B.reader._id } };
      await expect(model.updateOne({ _id: own._id }, gift)).rejects.toThrow(/propiedad/);
      own[owner] = B.reader._id;
      await expect(own.save()).rejects.toThrow(/propiedad/);
    });
    await as(null, () => expect(model.create(PRIVATE[name](A))).rejects.toThrow(/propiedad/));
    expect(await model.countDocuments()).toBe(1);
  });
});

describe.each(Object.keys(INTERNAL))('%s: solo el sistema', (name) => {
  it('ni su dueño ni el administrador la leen o escriben desde una petición', async () => {
    const model = models[name];
    await model.create(INTERNAL[name](A));
    for (const who of [readerOf(A), { user: await createAdmin() }, null]) {
      await as(who, async () => {
        expect(await model.find()).toEqual([]);
        expect((await model.deleteMany({})).deletedCount).toBe(0);
        await expect(model.create(INTERNAL[name](B))).rejects.toThrow(/propiedad/);
      });
    }
    expect(await model.countDocuments()).toBe(1);
  });
});

describe('reservas, ofertas, precios, reseñas y librerías', () => {
  it('una reserva la ven su lector y su librería, y nadie más', async () => {
    const seen = async (who) =>
      (await as(who, () => Reservation.find())).map(({ _id }) => String(_id));
    expect(await seen(readerOf(A))).toEqual([String(A.reservation._id)]);
    expect(await seen(storeOf(A))).toEqual([String(A.reservation._id)]);
    expect(await seen(null)).toEqual([]);
    // Sin cargar su librería, una cuenta de librería no ve las reservas que recibe
    expect(await seen({ user: A.owner })).toEqual([]);
  });

  it('lo público se lee entero, pero cada uno cambia solo lo suyo', async () => {
    const cases = [
      [StoreBook, storeOf(A), B.offer, { $set: { stock: 1 } }],
      [Store, storeOf(A), B.store, { $set: { phone: '1' } }],
      [Review, readerOf(A), B.review, { $set: { rating: 1 } }],
    ];
    for (const [model, who, foreign, change] of cases) {
      const total = await model.countDocuments();
      expect(await as(null, () => model.countDocuments())).toBe(total);
      await as(who, async () => {
        expect((await model.updateMany({}, change)).matchedCount).toBe(1);
        expect((await model.deleteOne({ _id: foreign._id })).deletedCount).toBe(0);
        const loaded = await model.findById(foreign._id);
        await expect(loaded.save()).rejects.toThrow(/propiedad/);
        await expect(loaded.deleteOne()).rejects.toThrow(/propiedad/);
      });
      expect((await as(null, () => model.deleteMany({}))).deletedCount).toBe(0);
      expect(await model.countDocuments()).toBe(total);
    }
  });

  it('las revisiones de precio son de su librería', async () => {
    const review = (side) => ({
      kind: 'offer',
      store_id: side.store._id,
      book_id: side.book._id,
      requested_price_cents: 400000,
    });
    await models.PriceReview.create([review(A), review(B)]);
    expect(await as(storeOf(A), () => models.PriceReview.find())).toHaveLength(1);
    expect(await as(readerOf(A), () => models.PriceReview.find())).toEqual([]);
    await as(storeOf(A), () =>
      expect(models.PriceReview.create(review(B))).rejects.toThrow(/propiedad/),
    );
  });
});

describe('cuentas y registro de acciones', () => {
  it('cada cuenta se ve y se cambia solo a sí misma', async () => {
    await as(readerOf(A), async () => {
      expect((await User.find()).map(({ email }) => email)).toEqual([A.reader.email]);
      const promote = await User.updateMany({}, { $set: { name: 'Cambiado' } });
      expect(promote.matchedCount).toBe(1);
    });
    expect(await as(null, () => User.find())).toEqual([]);
    expect((await User.findById(B.reader._id)).name).toBe(B.reader.name);
  });

  it('el registro lo lee el administrador y cualquiera puede añadir, nunca cambiar', async () => {
    const entry = { action: 'update', entity_type: 'user', entity_id: A.reader._id };
    const admin = { user: await createAdmin() };
    await as(readerOf(A), async () => {
      await models.AuditLog.create(entry);
      expect(await models.AuditLog.find()).toEqual([]);
    });
    expect(await as(admin, () => models.AuditLog.find())).toHaveLength(1);
    await as(admin, () => expect(models.AuditLog.deleteMany({})).rejects.toThrow(/inmutable/));
  });

  it('el administrador no tiene límite de dueño y el sistema tampoco', async () => {
    await Notification.create(PRIVATE.Notification(A));
    await Favorite.create(PRIVATE.Favorite(B));
    await as({ user: await createAdmin() }, async () => {
      expect(await Reservation.countDocuments()).toBe(2);
      expect((await Favorite.deleteMany({})).deletedCount).toBe(1);
    });
    expect(await Notification.countDocuments()).toBe(1);
  });
});
