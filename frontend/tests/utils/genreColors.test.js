import { describe, expect, it } from 'vitest';
import { genreTone } from '../../src/utils/genreColors.js';

describe('genreTone', () => {
  it('mantiene los colores aprobados de la propuesta D', () => {
    expect(genreTone('novela')).toEqual({
      tint: 'bg-genre-teal-bg',
      text: 'text-genre-teal-fg',
    });
    expect(genreTone('infantil').tint).toBe('bg-genre-sky-bg');
  });

  it('usa el tono neutro para un género desconocido o ausente', () => {
    expect(genreTone('inventado')).toEqual(genreTone(undefined));
    expect(genreTone(undefined).tint).toBe('bg-genre-slate-bg');
  });
});
