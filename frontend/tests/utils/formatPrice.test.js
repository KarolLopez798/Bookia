import { describe, expect, it } from 'vitest';
import { formatPrice } from '../../src/utils/formatPrice.js';

describe('formatPrice', () => {
  it('formatea centavos de peso mexicano', () => {
    expect(formatPrice(39900)).toBe('$399.00');
    expect(formatPrice(18550, 'MXN')).toBe('$185.50');
  });

  it('formatea el cero y los miles', () => {
    expect(formatPrice(0)).toBe('$0.00');
    expect(formatPrice(123456)).toBe('$1,234.56');
  });
});
