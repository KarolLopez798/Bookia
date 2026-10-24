// Autores y editoriales: CRUD, nombres únicos sin tildes, renombrado y borrado protegido
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createAuthor,
  createBook,
  createPublisher,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let cookie;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  cookie = await loginAs(app, await createAdmin());
});
afterAll(stopDb);

describe.each([
  ['authors', 'AUTHOR_IN_USE'],
  ['publishers', 'PUBLISHER_IN_USE'],
])('/api/%s', (resource, inUseCode) => {
  const base = `/api/${resource}`;

  it('crea, lista con búsqueda, consulta, renombra y borra con auditoría', async () => {
    const created = await request(app)
      .post(base)
      .set('Cookie', cookie)
      .send({ name: ' José Émile ' });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), name: 'José Émile' });

    const list = await request(app).get(base).query({ q: 'jose emi' });
    expect(list.body.items).toEqual([created.body]);

    const detail = await request(app).get(`${base}/${created.body.id}`);
    expect(detail.body).toEqual({ ...created.body, books: 0 });

    const renamed = await request(app)
      .patch(`${base}/${created.body.id}`)
      .set('Cookie', cookie)
      .send({ name: 'José Emilio' });
    expect(renamed.body.name).toBe('José Emilio');

    const removed = await request(app).delete(`${base}/${created.body.id}`).set('Cookie', cookie);
    expect(removed.status).toBe(204);
    const actions = await AuditLog.find().sort({ created_at: 1, _id: 1 }).lean();
    expect(actions.map((entry) => entry.action)).toEqual(['create', 'update', 'delete']);
    expect((await request(app).get(`${base}/${created.body.id}`)).status).toBe(404);
  });

  it('no admite nombres repetidos aunque cambien mayúsculas o tildes', async () => {
    await request(app).post(base).set('Cookie', cookie).send({ name: 'Cátedra' });
    const res = await request(app).post(base).set('Cookie', cookie).send({ name: 'CATEDRA' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NAME_TAKEN');
  });

  it(`no deja borrar un registro referenciado por un libro (${inUseCode})`, async () => {
    const doc = resource === 'authors' ? await createAuthor() : await createPublisher();
    await createBook(resource === 'authors' ? { authors: [doc] } : { publisher_id: doc._id });
    const res = await request(app).delete(`${base}/${doc._id}`).set('Cookie', cookie);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(inUseCode);
    const detail = await request(app).get(`${base}/${doc._id}`);
    expect(detail.body.books).toBe(1);
  });

  it('valida el cuerpo y responde 404 a ids inexistentes', async () => {
    expect((await request(app).post(base).set('Cookie', cookie).send({ name: '' })).status).toBe(
      400,
    );
    const missing = await request(app)
      .patch(`${base}/64b000000000000000000000`)
      .set('Cookie', cookie)
      .send({ name: 'X' });
    expect(missing.status).toBe(404);
  });
});

it('renombrar un autor actualiza la búsqueda por autor de sus libros', async () => {
  const author = await createAuthor('Autor Antiguo');
  await createBook({ title: 'Libro renombrado', authors: [author] });
  await request(app)
    .patch(`/api/authors/${author._id}`)
    .set('Cookie', cookie)
    .send({ name: 'Nombre Nuevo' });
  expect((await request(app).get('/api/books').query({ q: 'antiguo' })).body.total).toBe(0);
  const found = await request(app).get('/api/books').query({ q: 'nombre nuevo' });
  expect(found.body.items[0].authors[0].name).toBe('Nombre Nuevo');
});
