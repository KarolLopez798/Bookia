import { describe, expect, it } from 'vitest';
import { formatDateTime } from '../../src/utils/formatDate.js';

describe('formatDateTime', () => {
  it('formatea fechas ISO y Date, y devuelve vacío si no son válidas', () => {
    const text = formatDateTime('2026-10-22T18:30:00Z');
    expect(text).toMatch(/2026/);
    expect(formatDateTime(new Date('2026-01-05T12:00:00Z'))).toMatch(/2026/);
    expect(formatDateTime('no es una fecha')).toBe('');
    expect(formatDateTime(undefined)).toBe('');
  });
});
