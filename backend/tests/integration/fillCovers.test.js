// Relleno de portadas desde Open Library (covers:fill), con un cliente simulado: sin red
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditLog, Book } from '../../src/models/index.js';
import {
  fillCovers,
  findCover,
  isRealIsbn,
  normalizeText,
  openLibraryClient,
  parseArgs,
  pickByAuthor,
  pickByTitle,
} from '../../src/scripts/fillCovers.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createAuthor, createBook } from '../helpers/factories.js';

beforeAll(startDb);
beforeEach(clearDb);
afterAll(stopDb);

/** Cliente simulado: respuestas por título (búsqueda por título) y por consulta libre. */
function fakeClient({ isbnCovers = [], byTitle = {}, byQuery = {} } = {}) {
  return {
    hasIsbnCover: vi.fn(async (isbn) => isbnCovers.includes(isbn)),
    search: vi.fn(async (params) => (params.q ? byQuery[params.q] : byTitle[params.title]) ?? []),
  };
}

describe('elección de la portada', () => {
  it('compara títulos sin tildes ni mayúsculas y por su comienzo', () => {
    expect(normalizeText('¿Sueñan los ANDROIDES?')).toBe('suenan los androides');
    const docs = [
      { title: 'Otra cosa', cover_i: 1 },
      { title: 'El León, la bruja y el armario', cover_i: 2 },
    ];
    expect(pickByTitle(docs, 'El leon, la bruja')).toMatchObject({ cover_i: 2 });
    expect(pickByTitle([{ title: 'El León', cover_i: null }], 'El león')).toBeNull();
  });

  it('por autor exige el apellido y una portada', () => {
    const docs = [
      { title: 'Neuromancer', author_name: ['Someone Else'], cover_i: 1 },
      { title: 'Neuromancer', author_name: ['William Gibson'], cover_i: 9 },
    ];
    expect(pickByAuthor(docs, 'William Gibson')).toMatchObject({ cover_i: 9 });
    expect(pickByAuthor(docs, 'Ursula K. Le Guin')).toBeNull();
  });

  it('distingue los ISBN reales de los de ejemplo (979-0)', () => {
    expect(isRealIsbn('9780307474728')).toBe(true);
    expect(isRealIsbn('9790190000034')).toBe(false);
    expect(isRealIsbn(undefined)).toBe(false);
  });

  it('prueba los tres niveles en orden', async () => {
    const real = { title: 'Cien años de soledad', isbn: '9780307474728' };
    expect(
      await findCover(real, 'García Márquez', fakeClient({ isbnCovers: [real.isbn] })),
    ).toEqual({
      url: 'https://covers.openlibrary.org/b/isbn/9780307474728-M.jpg',
      via: 'isbn',
      match: real.isbn,
    });

    const translated = { title: 'Neuromante', isbn: '9790000000001' };
    const client = fakeClient({
      byQuery: {
        'Neuromante William Gibson': [
          { title: 'Neuromancer', author_name: ['William Gibson'], cover_i: 7 },
        ],
      },
    });
    expect(await findCover(translated, 'William Gibson', client)).toEqual({
      url: 'https://covers.openlibrary.org/b/id/7-M.jpg',
      via: 'autor',
      match: 'Neuromancer',
    });
    // El ISBN de ejemplo no se consulta
    expect(client.hasIsbnCover).not.toHaveBeenCalled();
    expect(await findCover({ title: 'Inexistente' }, 'Nadie', fakeClient())).toBeNull();
  });

  it('el cliente se identifica, espera entre peticiones y entiende el 404 de default=false', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ docs: [{ title: 'Aura' }] }) })
      .mockResolvedValueOnce({ status: 302 })
      .mockResolvedValueOnce({ status: 404 });
    const client = openLibraryClient({ fetchImpl, delayMs: 0 });
    expect(await client.search({ title: 'Aura' })).toEqual([{ title: 'Aura' }]);
    expect(fetchImpl.mock.calls[0][0]).toMatch(
      /^https:\/\/openlibrary\.org\/search\.json\?title=Aura/,
    );
    expect(fetchImpl.mock.calls[0][1].headers['User-Agent']).toMatch(/Bookia/);
    expect(await client.hasIsbnCover('9780307474728')).toBe(true);
    expect(fetchImpl.mock.calls[1][0]).toMatch(/default=false$/);
    expect(await client.hasIsbnCover('9780307474728')).toBe(false);
  });

  it('lee --apply y --limit', () => {
    expect(parseArgs([])).toEqual({ apply: false, limit: 0, force: false });
    expect(parseArgs(['--apply', '--limit', '5'])).toMatchObject({ apply: true, limit: 5 });
    expect(() => parseArgs(['--limit', 'x'])).toThrow(/--limit/);
  });
});

describe('fillCovers', () => {
  async function seed() {
    const rulfo = await createAuthor('Juan Rulfo');
    const fuentes = await createAuthor('Carlos Fuentes');
    const paramo = await createBook({
      title: 'Pedro Páramo',
      authors: [rulfo],
      isbn: '9788437604183',
    });
    const aura = await createBook({ title: 'Aura', authors: [fuentes], isbn: '9790190000034' });
    const sinNada = await createBook({ title: 'Libro local', authors: [fuentes], isbn: undefined });
    const conPortada = await createBook({
      title: 'Ya tiene portada',
      authors: [fuentes],
      cover_url: 'https://covers.openlibrary.org/b/id/1-M.jpg',
    });
    const client = fakeClient({
      isbnCovers: ['9788437604183'],
      byTitle: { Aura: [{ title: 'Aura', cover_i: 55 }] },
    });
    return { paramo, aura, sinNada, conPortada, client };
  }

  it('la simulación informa sin escribir nada', async () => {
    const { client } = await seed();
    const report = await fillCovers({ client, log: () => {} });
    expect(report).toMatchObject({
      revisados: 3,
      encontradas: 2,
      guardadas: 0,
      por_via: { isbn: 1, titulo: 1 },
      sin_portada: ['Libro local'],
    });
    expect(await Book.collection.countDocuments({ cover_url: { $type: 'string' } })).toBe(1);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it('con apply guarda las portadas encontradas, las audita y no toca las que ya había', async () => {
    const { paramo, aura, sinNada, conPortada, client } = await seed();
    const report = await fillCovers({ apply: true, client, log: () => {} });
    expect(report).toMatchObject({ encontradas: 2, guardadas: 2 });
    const cover = async (book) => (await Book.findById(book._id).lean()).cover_url ?? null;
    expect(await cover(paramo)).toBe('https://covers.openlibrary.org/b/isbn/9788437604183-M.jpg');
    expect(await cover(aura)).toBe('https://covers.openlibrary.org/b/id/55-M.jpg');
    expect(await cover(sinNada)).toBeNull();
    expect(await cover(conPortada)).toBe('https://covers.openlibrary.org/b/id/1-M.jpg');
    const audit = await AuditLog.find({ entity_type: 'book' }).lean();
    expect(audit).toHaveLength(2);
    expect(audit[0]).toMatchObject({
      user_id: null,
      action: 'update',
      before: { cover_url: null },
    });

    // Repetirlo no cambia nada: ya no quedan libros con portada encontrable
    const again = await fillCovers({ apply: true, client, log: () => {} });
    expect(again).toMatchObject({ revisados: 1, guardadas: 0 });
  });

  it('no toca un libro con la portada subida (V3)', async () => {
    const { paramo, client } = await seed();
    await Book.updateOne({ _id: paramo._id }, { cover_file_id: paramo._id });
    await fillCovers({ apply: true, client, log: () => {} });
    expect((await Book.findById(paramo._id).lean()).cover_url ?? null).toBeNull();
  });

  it('--limit revisa solo los primeros y un error de red no detiene el resto', async () => {
    const { client } = await seed();
    client.search.mockRejectedValueOnce(new Error('sin conexión'));
    const lines = [];
    const report = await fillCovers({ limit: 2, client, log: (line) => lines.push(line) });
    expect(report.revisados).toBe(2);
    expect(lines.some((line) => line.includes('sin conexión'))).toBe(true);
  });
});
