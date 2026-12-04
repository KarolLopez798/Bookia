// Comprobación y limpieza de las portadas subidas (V3 T034, FR-020)
import { describe, expect, it } from 'vitest';
import { cleanImage } from '../../../src/utils/imageSignature.js';
import { SECRET, jpeg, png, webp, withMetadata } from '../../helpers/images.js';

const codeOf = (buffer) => {
  try {
    cleanImage(buffer);
    return 'admitida';
  } catch (error) {
    return error.code;
  }
};

describe.each([
  ['image/jpeg', jpeg],
  ['image/png', png],
  ['image/webp', webp],
])('%s', (contentType, sample) => {
  it('admite una imagen real y lee sus dimensiones', () => {
    expect(cleanImage(sample())).toMatchObject({ contentType, width: 120, height: 180 });
  });

  it('una imagen sin metadatos no cambia ni un byte', () => {
    expect(cleanImage(sample()).buffer.equals(sample())).toBe(true);
  });

  it('quita los metadatos y los datos añadidos al final, y deja la imagen igual', () => {
    const dirty = withMetadata(contentType);
    expect(dirty.includes(SECRET)).toBe(true);
    const { buffer } = cleanImage(dirty);
    expect(buffer.includes(SECRET)).toBe(false);
    expect(buffer.equals(sample())).toBe(true);
  });

  it('rechaza un archivo cortado en cualquier punto', () => {
    const whole = sample();
    for (const part of [0.1, 0.3, 0.6, 0.95]) {
      const cut = whole.subarray(0, Math.floor(whole.length * part));
      expect(codeOf(cut)).toMatch(/INVALID_IMAGE|UNSUPPORTED_IMAGE/);
    }
  });
});

it('rechaza lo que no es una imagen admitida, se llame como se llame', () => {
  const samples = ['%PDF-1.7 …', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'GIF89a…', ''];
  for (const text of samples) expect(codeOf(Buffer.from(text))).toBe('UNSUPPORTED_IMAGE');
  // Firma de JPEG con HTML detrás
  const disguised = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('<script>')]);
  expect(codeOf(disguised)).toBe('INVALID_IMAGE');
});

it('rechaza las demasiado pequeñas y las enormes', () => {
  expect(codeOf(png(99, 180))).toBe('INVALID_IMAGE');
  expect(codeOf(png(100, 100))).toBe('admitida');
  expect(codeOf(png(120, 4001))).toBe('INVALID_IMAGE');
});
