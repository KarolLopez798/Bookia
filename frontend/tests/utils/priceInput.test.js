import { describe, expect, it } from 'vitest';
import {
  MAX_PRICE_ERROR,
  PRICE_ERROR,
  centsToInput,
  parseCappedPrice,
  parsePrice,
} from '../../src/utils/priceInput.js';

describe('parsePrice', () => {
  it('convierte pesos a centavos con punto, coma o sin decimales', () => {
    expect(parsePrice('329')).toEqual({ cents: 32900 });
    expect(parsePrice('329.5')).toEqual({ cents: 32950 });
    expect(parsePrice(' 18,50 ')).toEqual({ cents: 1850 });
    expect(parsePrice('0')).toEqual({ cents: 0 });
  });

  it('rechaza negativos, más de 2 decimales y texto', () => {
    for (const text of ['-5', '1.234', 'abc', '1.2.3', '$20']) {
      expect(parsePrice(text)).toEqual({ error: PRICE_ERROR });
    }
  });

  it('marca el campo vacío', () => {
    expect(parsePrice('')).toEqual({ empty: true });
    expect(parsePrice(undefined)).toEqual({ empty: true });
  });
});

describe('centsToInput', () => {
  it('muestra los centavos como pesos con dos decimales', () => {
    expect(centsToInput(32900)).toBe('329.00');
    expect(centsToInput(1850)).toBe('18.50');
    expect(centsToInput(null)).toBe('');
  });
});

describe('parseCappedPrice (T110)', () => {
  it('admite hasta $10,000.00 y rechaza lo que pasa de ahí', () => {
    expect(parseCappedPrice('10000')).toEqual({ cents: 1_000_000 });
    expect(parseCappedPrice('10000.01')).toEqual({ error: MAX_PRICE_ERROR });
    expect(parseCappedPrice('')).toEqual({ empty: true });
    expect(parseCappedPrice('abc')).toEqual({ error: PRICE_ERROR });
  });
});
