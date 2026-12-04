// Portadas subidas (V3 T035; FR-019 a FR-022)
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { startCoverPurgeJob } from '../../src/jobs/purgeOrphanCovers.js';
import { Book } from '../../src/models/index.js';
import { purgeOrphanCovers } from '../../src/services/coverStorage.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createAuthor,
  createBook,
  createGenre,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';
import { SECRET, jpeg, png, withMetadata } from '../helpers/images.js';

const app = createApp();
const EXTERNAL = 'https://covers.openlibrary.org/b/id/1-M.jpg';
const DAY_MS = 24 * 60 * 60 * 1000;
let cookie;

const files = () => mongoose.connection.db.collection('covers.files');
const chunks = () => mongoose.connection.db.collection('covers.chunks');
const upload = (body = jpeg(), type = 'image/jpeg', as = cookie) =>
  request(app).post('/api/covers').set('Cookie', as).set('Content-Type', type).send(body);
const uploadId = async (...args) => (await upload(...args)).body.cover_file_id;
const patch = (book, changes) =>
  request(app).patch(`/api/books/${book._id}`).set('Cookie', cookie).send(changes);
const getCover = (id) => request(app).get(`/api/covers/${id}`).buffer(true);

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  await files().deleteMany({});
  await chunks().deleteMany({});
  cookie = await loginAs(app, await createAdmin());
});
afterAll(stopDb);

describe('subir', () => {
  it('guarda la imagen sin metadatos y la sirve a cualquiera con caché permanente', async () => {
    const id = await uploadId(withMetadata('image/jpeg'));
    const res = await getCover(id);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.body.equals(jpeg())).toBe(true);
    expect(res.body.includes(SECRET)).toBe(false);
  });

  it('manda el contenido, no el tipo declarado', async () => {
    const id = await uploadId(png(), 'image/jpeg');
    expect((await getCover(id)).headers['content-type']).toBe('image/png');
  });

  it.each([
    ['otro tipo', Buffer.from('%PDF-1.7'), 'application/pdf', 415, 'UNSUPPORTED_IMAGE'],
    ['un PDF disfrazado', Buffer.from('%PDF-1.7'), 'image/jpeg', 415, 'UNSUPPORTED_IMAGE'],
    ['una imagen rota', jpeg().subarray(0, 400), 'image/jpeg', 422, 'INVALID_IMAGE'],
    ['más de 5 MB', Buffer.alloc(5 * 1024 * 1024 + 1), 'image/jpeg', 413, 'IMAGE_TOO_LARGE'],
  ])('rechaza %s y no guarda nada', async (_case, body, type, status, code) => {
    const res = await upload(body, type);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
    expect(await files().countDocuments()).toBe(0);
  });

  it('una librería suspendida no puede subir', async () => {
    const { user } = await createStoreOwner({ store: { status: 'suspended' } });
    expect((await upload(jpeg(), 'image/jpeg', await loginAs(app, user))).status).toBe(403);
  });

  it('una portada que no existe responde 404', async () => {
    expect((await getCover('0123456789abcdef01234567')).status).toBe(404);
  });
});

describe('usarla en un libro', () => {
  it('sustituye a la dirección externa, y al cambiarla el archivo anterior desaparece', async () => {
    const book = await createBook({ cover_url: EXTERNAL });
    const first = await uploadId();
    const res = await patch(book, { cover_file_id: first });
    expect(res.body.cover_url).toBe(`/api/covers/${first}`);
    expect((await Book.findById(book._id)).cover_url).toBeNull();
    // Guardar otra vez con la misma imagen no la borra
    expect((await patch(book, { title: 'Otro', cover_file_id: first })).status).toBe(200);
    expect((await getCover(first)).status).toBe(200);

    const second = await uploadId(png(), 'image/png');
    await patch(book, { cover_file_id: second });
    expect((await getCover(first)).status).toBe(404);
    expect((await patch(book, { cover_url: EXTERNAL })).body.cover_url).toBe(EXTERNAL);
    expect((await getCover(second)).status).toBe(404);
    expect(await chunks().countDocuments()).toBe(0);
  });

  it('quitarla deja el libro sin portada, y cambiar otro campo la conserva', async () => {
    const book = await createBook();
    const id = await uploadId();
    await patch(book, { cover_file_id: id });
    expect((await patch(book, { title: 'Otro' })).body.cover_url).toBe(`/api/covers/${id}`);
    const res = await patch(book, { cover_file_id: null, cover_url: null });
    expect(res.body.cover_url).toBeNull();
    expect(await files().countDocuments()).toBe(0);
  });

  it('al borrar el libro se borra su archivo', async () => {
    const book = await createBook();
    const id = await uploadId();
    await patch(book, { cover_file_id: id });
    await request(app).delete(`/api/books/${book._id}`).set('Cookie', cookie);
    expect((await getCover(id)).status).toBe(404);
  });

  it('rechaza las dos a la vez, una inexistente y la de otro libro', async () => {
    const [book, other] = [await createBook(), await createBook()];
    const id = await uploadId();
    expect((await patch(book, { cover_file_id: id, cover_url: EXTERNAL })).status).toBe(400);
    await patch(other, { cover_file_id: id });
    for (const value of [id, '0123456789abcdef01234567']) {
      const res = await patch(book, { cover_file_id: value });
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].field).toBe('cover_file_id');
    }
    expect((await getCover(id)).status).toBe(200);
  });

  it('una librería la usa al proponer un título, pero no la imagen que subió otra', async () => {
    const [mine, rival] = [await createStoreOwner(), await createStoreOwner()];
    const as = await loginAs(app, mine.user);
    const propose = async (cover_file_id) =>
      request(app)
        .post('/api/books')
        .set('Cookie', as)
        .send({
          title: 'Libro local',
          author_ids: [String((await createAuthor())._id)],
          genre_id: String((await createGenre())._id),
          cover_file_id,
          confirm_distinct: true,
        });
    const stolen = await uploadId(jpeg(), 'image/jpeg', await loginAs(app, rival.user));
    expect((await propose(stolen)).status).toBe(400);
    const id = await uploadId(jpeg(), 'image/jpeg', as);
    const res = await propose(id);
    expect(res.status).toBe(201);
    expect(res.body.cover_url).toBe(`/api/covers/${id}`);
  });
});

describe('purga', () => {
  it('a las 24 horas borra solo las que ningún libro usa', async () => {
    const used = await uploadId();
    await patch(await createBook(), { cover_file_id: used });
    const orphan = await uploadId();
    expect(await purgeOrphanCovers()).toBe(0);
    expect(await purgeOrphanCovers(new Date(Date.now() + DAY_MS + 1000))).toBe(1);
    expect((await getCover(orphan)).status).toBe(404);
    expect((await getCover(used)).status).toBe(200);
  });

  it('el trabajo periódico la ejecuta', async () => {
    const orphan = await uploadId();
    await files().updateMany({}, { $set: { uploadDate: new Date(Date.now() - 2 * DAY_MS) } });
    const job = startCoverPurgeJob({ intervalMs: 20 });
    await vi.waitFor(async () => expect((await getCover(orphan)).status).toBe(404));
    job.stop();
  });
});
