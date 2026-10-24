// Dominios de portadas y CSP (T108)
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COVER_HOSTS,
  cspDirectives,
  cspString,
  isAllowedCoverUrl,
  parseCoverHosts,
} from '../../../src/utils/contentSecurityPolicy.js';

describe('parseCoverHosts', () => {
  it('normaliza la lista, quita repetidos y usa Open Library por defecto', () => {
    expect(
      parseCoverHosts(' Covers.OpenLibrary.org, books.google.com ,covers.openlibrary.org'),
    ).toEqual(['covers.openlibrary.org', 'books.google.com']);
    expect(parseCoverHosts()).toEqual([DEFAULT_COVER_HOSTS]);
  });

  it('rechaza listas vacías y elementos que no son dominios', () => {
    expect(() => parseCoverHosts(' , ')).toThrow(/COVER_HOSTS/);
    for (const bad of [
      'https://covers.openlibrary.org',
      'ejemplo.com/ruta',
      'ejemplo.com:8080',
      'localhost',
    ]) {
      expect(() => parseCoverHosts(bad)).toThrow(/no válidos/);
    }
  });
});

describe('isAllowedCoverUrl', () => {
  const hosts = ['covers.openlibrary.org'];

  it('solo admite https del dominio exacto', () => {
    expect(isAllowedCoverUrl('https://covers.openlibrary.org/b/id/1-M.jpg', hosts)).toBe(true);
    expect(isAllowedCoverUrl('https://COVERS.openlibrary.org/x.jpg', hosts)).toBe(true);
    expect(isAllowedCoverUrl('http://covers.openlibrary.org/x.jpg', hosts)).toBe(false);
    expect(isAllowedCoverUrl('https://evil.covers.openlibrary.org/x.jpg', hosts)).toBe(false);
    expect(isAllowedCoverUrl('https://covers.openlibrary.org.evil.com/x.jpg', hosts)).toBe(false);
    expect(isAllowedCoverUrl('no es una url', hosts)).toBe(false);
  });
});

describe('cspString', () => {
  it('limita las imágenes al propio sitio, data: y los dominios permitidos', () => {
    const csp = cspString(['covers.openlibrary.org', 'books.google.com']);
    expect(csp).toContain(
      "img-src 'self' data: https://covers.openlibrary.org https://books.google.com",
    );
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(cspDirectives(['a.com'])['default-src']).toEqual(["'self'"]);
  });
});
