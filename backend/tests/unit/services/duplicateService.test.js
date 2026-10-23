// Detección de posibles duplicados (FR-016, research V2-R5; T023)
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Book } from '../../../src/models/Book.js';
import { findDuplicates } from '../../../src/services/duplicateService.js';
import { clearDb, startDb, stopDb } from '../../helpers/db.js';
import { createAuthor, createBook, makeIsbn13 } from '../../helpers/factories.js';

let cien;
let otherAuthorSameTitle;

beforeAll(async () => {
  await startDb();
  await clearDb();
  const gabo = await createAuthor('Gabriel García Márquez');
  const other = await createAuthor('Autora Distinta');
  cien = await createBook({
    title: 'Cien años de soledad',
    authors: [gabo],
    isbn: makeIsbn13(7001),
  });
  otherAuthorSameTitle = await createBook({
    title: 'Cien años de soledad',
    authors: [other],
    isbn: undefined,
  });
  await createBook({ title: 'El amor en los tiempos del cólera', authors: [gabo] });
});
afterAll(stopDb);

const matchesOf = (candidates) => candidates.map(({ match, book }) => [match, String(book._id)]);

describe('findDuplicates', () => {
  it('el ISBN con guiones coincide con el normalizado', async () => {
    const isbn = makeIsbn13(7001);
    const formatted = `${isbn.slice(0, 3)}-${isbn.slice(3)}`;
    const [first] = await findDuplicates({ isbn: formatted, title: 'Otro título' });
    expect(first).toMatchObject({ match: 'isbn' });
    expect(String(first.book._id)).toBe(String(cien._id));
  });

  it('mismo título sin tildes y mismo autor es exact; con otro autor es similar', async () => {
    const candidates = await findDuplicates({
      title: 'CIEN AÑOS DE SOLEDAD',
      authorNames: ['gabriel garcia marquez'],
    });
    expect(matchesOf(candidates)).toEqual([
      ['exact', String(cien._id)],
      ['similar', String(otherAuthorSameTitle._id)],
    ]);
  });

  it('un título parcial o uno que contiene al existente es similar', async () => {
    const partial = await findDuplicates({
      title: 'Cien años',
      authorNames: ['Gabriel García Márquez'],
    });
    expect(matchesOf(partial)).toContainEqual(['similar', String(cien._id)]);

    const longer = await findDuplicates({
      title: 'Cien años de soledad (edición conmemorativa)',
      authorNames: ['Gabriel García Márquez'],
    });
    expect(matchesOf(longer)).toContainEqual(['similar', String(cien._id)]);
  });

  it('excluye el propio libro y no encuentra nada en títulos distintos', async () => {
    const candidates = await findDuplicates({
      title: 'Cien años de soledad',
      authorNames: ['Gabriel García Márquez'],
      excludeId: cien._id,
    });
    expect(candidates.map(({ book }) => String(book._id))).not.toContain(String(cien._id));
    expect(await findDuplicates({ title: 'Pedro Páramo', authorNames: ['Juan Rulfo'] })).toEqual(
      [],
    );
  });

  it('trata los caracteres especiales como texto literal', async () => {
    expect(await findDuplicates({ title: '.*(', authorNames: ['.*'] })).toEqual([]);
  });
  it('hace una sola consulta por autores aunque reciba muchos nombres repetidos', async () => {
    const find = vi.spyOn(Book, 'find');
    const candidates = await findDuplicates({
      title: 'El amor',
      authorNames: Array(400).fill('Gabriel García Márquez'),
    });
    // Mismo título, títulos que lo contienen y libros de los autores: tres consultas en total
    expect(find).toHaveBeenCalledTimes(3);
    expect(candidates.length).toBeGreaterThan(0);
    find.mockRestore();
  });
});
