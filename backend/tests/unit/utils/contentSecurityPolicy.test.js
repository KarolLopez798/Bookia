// Dominios de portadas y CSP (T108)
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COVER_HOSTS,
  coverImageSources,
  cspDirectives,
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

describe('cspDirectives', () => {
  it('limita las imágenes al propio sitio, data: y los dominios permitidos', () => {
    const csp = cspDirectives(['covers.openlibrary.org', 'books.google.com']);
    expect(csp['img-src'].slice(0, 4)).toEqual([
      "'self'",
      'data:',
      'https://covers.openlibrary.org',
      'https://books.google.com',
    ]);
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['default-src']).toEqual(["'self'"]);
  });

  it('admite los destinos de las redirecciones de Open Library, solo en la CSP', () => {
    // covers.openlibrary.org → archive.org → ia800703.us.archive.org
    const imgSrc = cspDirectives(['covers.openlibrary.org'])['img-src'];
    expect(imgSrc).toEqual([
      "'self'",
      'data:',
      'https://covers.openlibrary.org',
      'https://archive.org',
      'https://*.archive.org',
    ]);
    // Un dominio sin redirecciones conocidas no añade nada, y no se repiten
    expect(coverImageSources(['books.google.com'])).toEqual(['https://books.google.com']);
    expect(
      coverImageSources(['covers.openlibrary.org', 'archive.org']).filter(
        (source) => source === 'https://archive.org',
      ),
    ).toHaveLength(1);
    // La validación de cover_url no cambia: archive.org no es un dominio de portadas
    expect(
      isAllowedCoverUrl('https://archive.org/download/x.jpg', ['covers.openlibrary.org']),
    ).toBe(false);
  });
});
