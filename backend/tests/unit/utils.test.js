// Utilidades puras: ISBN, normalización, regex, paginación y errores de conexión
import { describe, expect, it } from 'vitest';
import { describeDbError } from '../../src/utils/dbErrors.js';
import { escapeRegExp } from '../../src/utils/escapeRegExp.js';
import { isValidIsbn, normalizeIsbn } from '../../src/utils/isbn.js';
import { normalizeSearch } from '../../src/utils/normalizeSearch.js';
import { emptyPage, parsePagination } from '../../src/utils/pagination.js';
import { buildAuthorSearch } from '../../src/services/bookRefsService.js';

describe('isbn', () => {
  it('normaliza guiones, espacios y la X', () => {
    expect(normalizeIsbn('84-376 0494-x')).toBe('843760494X');
  });

  it('valida ISBN-10 e ISBN-13', () => {
    expect(isValidIsbn('0-306-40615-2')).toBe(true);
    expect(isValidIsbn('080442957X')).toBe(true);
    expect(isValidIsbn('978-84-376-0494-7')).toBe(true);
    expect(isValidIsbn('9788437604948')).toBe(false);
    expect(isValidIsbn('X123456789')).toBe(false);
    expect(isValidIsbn('12345')).toBe(false);
  });
});

describe('búsqueda', () => {
  it('normaliza mayúsculas, tildes y espacios', () => {
    expect(normalizeSearch('  Cien   AÑOS ')).toBe('cien anos');
    expect(normalizeSearch(undefined)).toBe('');
  });

  it('escapa los caracteres especiales de regex', () => {
    expect(escapeRegExp('.*(')).toBe('\\.\\*\\(');
    expect(new RegExp(escapeRegExp('a+b')).test('a+b')).toBe(true);
  });

  it('une los autores en el orden de author_ids', () => {
    const authors = [
      { _id: 'b', name_search: 'neil gaiman' },
      { _id: 'a', name_search: 'terry pratchett' },
    ];
    expect(buildAuthorSearch(['a', 'b'], authors)).toBe('terry pratchett | neil gaiman');
  });
});

describe('paginación', () => {
  it('aplica valores por defecto y el límite máximo', () => {
    expect(parsePagination()).toEqual({ page: 1, limit: 20 });
    expect(parsePagination({ page: 3, limit: 500 })).toEqual({ page: 3, limit: 50 });
    expect(parsePagination({ page: 0, limit: -1 })).toEqual({ page: 1, limit: 20 });
    expect(emptyPage({ page: 2, limit: 10 })).toEqual({
      items: [],
      page: 2,
      limit: 10,
      total: 0,
      total_pages: 0,
    });
  });
});

describe('describeDbError', () => {
  it('traduce los fallos típicos de Atlas', () => {
    expect(describeDbError(new Error('bad auth : authentication failed'))).toMatch(/contraseña/);
    expect(describeDbError(new Error('querySrv ENOTFOUND _mongodb._tcp.x'))).toMatch(/clúster/);
    expect(describeDbError(new Error('Server selection timed out after 10000 ms'))).toMatch(
      /Network Access/,
    );
    expect(describeDbError(new Error('otro'))).toBe('otro');
  });
});
