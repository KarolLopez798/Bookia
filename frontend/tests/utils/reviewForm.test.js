import { describe, expect, it } from 'vitest';
import { readersLabel, validateReport, validateReview } from '../../src/utils/reviewForm.js';

describe('validateReview', () => {
  it('exige una calificación de 1 a 5 y un comentario de hasta 2000 caracteres', () => {
    expect(validateReview({ rating: 4, comment: ' Bien ' })).toEqual({});
    expect(validateReview({ rating: 0, comment: 'Bien' })).toEqual({
      rating: 'Elige una calificación de 1 a 5 estrellas',
    });
    expect(validateReview({ rating: 6, comment: '   ' })).toMatchObject({
      rating: expect.any(String),
      comment: 'Escribe un comentario',
    });
    expect(validateReview({ rating: 5, comment: 'x'.repeat(2001) }).comment).toBe(
      'El comentario no puede superar 2000 caracteres',
    );
    expect(validateReview({ rating: 5, comment: 'x'.repeat(2000) })).toEqual({});
  });
});

describe('validateReport', () => {
  it('exige el motivo y, con «Otro», una descripción de hasta 500 caracteres', () => {
    expect(validateReport({ reason: '', description: '' })).toEqual({ reason: 'Elige un motivo' });
    expect(validateReport({ reason: 'spam', description: '' })).toEqual({});
    expect(validateReport({ reason: 'other', description: '  ' })).toEqual({
      description: 'Describe el motivo del reporte',
    });
    expect(validateReport({ reason: 'other', description: 'Suplanta a alguien' })).toEqual({});
    expect(validateReport({ reason: 'other', description: 'x'.repeat(501) }).description).toBe(
      'La descripción no puede superar 500 caracteres',
    );
  });
});

describe('readersLabel', () => {
  it('concuerda en número', () => {
    expect(readersLabel(1)).toBe('1 lector');
    expect(readersLabel(5)).toBe('5 lectores');
  });
});
