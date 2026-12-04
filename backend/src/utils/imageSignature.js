// Comprueba y limpia las portadas subidas (V3, FR-020; research V3-R7) sin dependencias: reconoce el
// formato por su contenido, lee las dimensiones y descarta todo lo que no hace falta para dibujar la
// imagen (EXIF con la ubicación, XMP, comentarios, miniaturas y datos añadidos al final)
import { HttpError } from './httpError.js';

export const MIN_SIDE = 100;
export const MAX_SIDE = 4000;

const invalid = () =>
  new HttpError(422, 'INVALID_IMAGE', 'El archivo está dañado o no es una imagen válida');

const ascii = (buffer, start, end) => buffer.toString('latin1', start, end);

// --- JPEG: segmentos FF xx con su longitud ------------------------------------------------------
const isStandalone = (marker) => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
// C4 (Huffman), C8 (reservado) y CC (aritmética) no describen el cuadro
const isFrame = (marker) =>
  marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);

/** Se conservan JFIF (APP0), el perfil de color (APP2 ICC) y la marca de color de Adobe (APP14). */
function keepJpegSegment(marker, data) {
  if (marker === 0xfe) return false;
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe2) return ascii(data, 0, 11) === 'ICC_PROFILE';
  return marker === 0xe0 || marker === 0xee;
}

function cleanJpeg(source) {
  const parts = [source.subarray(0, 2)];
  let size = null;
  let position = 2;
  while (position < source.length) {
    if (source[position] !== 0xff) throw invalid();
    const marker = source[position + 1];
    if (marker === 0xff) {
      position += 1;
      continue;
    }
    if (marker === 0xd9) {
      if (!size) throw invalid();
      // Fin de la imagen: lo que venga después (vídeos de «foto en movimiento») se descarta
      parts.push(source.subarray(position, position + 2));
      return { buffer: Buffer.concat(parts), ...size };
    }
    if (isStandalone(marker)) {
      parts.push(source.subarray(position, position + 2));
      position += 2;
      continue;
    }
    if (position + 4 > source.length) throw invalid();
    const end = position + 2 + source.readUInt16BE(position + 2);
    if (end <= position + 3 || end > source.length) throw invalid();
    const data = source.subarray(position + 4, end);
    if (isFrame(marker) && data.length >= 5) {
      size = { height: data.readUInt16BE(1), width: data.readUInt16BE(3) };
    }
    if (keepJpegSegment(marker, data)) parts.push(source.subarray(position, end));
    position = end;
    if (marker === 0xda) {
      // Datos comprimidos: hasta un FF que no sea relleno (FF 00) ni reinicio (FF D0 a D7)
      const start = position;
      while (
        position < source.length &&
        !(
          source[position] === 0xff &&
          source[position + 1] !== 0x00 &&
          !isStandalone(source[position + 1])
        )
      ) {
        position += 1;
      }
      parts.push(source.subarray(start, position));
    }
  }
  throw invalid();
}

// --- PNG: bloques longitud, tipo, datos y CRC ----------------------------------------------------
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_CHUNKS = new Set(
  'IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB iCCP sBIT bKGD pHYs'.split(' '),
);

function cleanPng(source) {
  const parts = [source.subarray(0, 8)];
  let size = null;
  let position = 8;
  while (position + 12 <= source.length) {
    const length = source.readUInt32BE(position);
    const type = ascii(source, position + 4, position + 8);
    const end = position + 12 + length;
    if (end > source.length) throw invalid();
    if (!size) {
      if (type !== 'IHDR' || length !== 13) throw invalid();
      size = {
        width: source.readUInt32BE(position + 8),
        height: source.readUInt32BE(position + 12),
      };
    }
    if (PNG_CHUNKS.has(type)) parts.push(source.subarray(position, end));
    if (type === 'IEND') return { buffer: Buffer.concat(parts), ...size };
    position = end;
  }
  throw invalid();
}

// --- WebP: contenedor RIFF con bloques de longitud par -------------------------------------------
const WEBP_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
const EXIF_AND_XMP_FLAGS = 0x08 | 0x04;

function webpSize(type, data) {
  if (type === 'VP8X' && data.length >= 10) {
    return { width: data.readUIntLE(4, 3) + 1, height: data.readUIntLE(7, 3) + 1 };
  }
  if (type === 'VP8 ' && data.length >= 10 && data.readUIntBE(3, 3) === 0x9d012a) {
    return { width: data.readUInt16LE(6) & 0x3fff, height: data.readUInt16LE(8) & 0x3fff };
  }
  if (type === 'VP8L' && data.length >= 5 && data[0] === 0x2f) {
    const bits = data.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

function cleanWebp(source) {
  const end = Math.min(source.length, 8 + source.readUInt32LE(4));
  const parts = [];
  let size = null;
  let hasPixels = false;
  let position = 12;
  while (position + 8 <= end) {
    const type = ascii(source, position, position + 4);
    const length = source.readUInt32LE(position + 4);
    const next = position + 8 + length + (length % 2);
    if (position + 8 + length > end) throw invalid();
    const chunk = Buffer.from(source.subarray(position, next));
    const data = chunk.subarray(8, 8 + length);
    size ??= webpSize(type, data);
    hasPixels ||= ['VP8 ', 'VP8L', 'ANMF'].includes(type);
    if (type === 'VP8X') data[0] &= ~EXIF_AND_XMP_FLAGS;
    if (WEBP_CHUNKS.has(type)) parts.push(chunk);
    position = next;
  }
  if (!size || !hasPixels) throw invalid();
  const body = Buffer.concat(parts);
  const head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  return { buffer: Buffer.concat([head, body]), ...size };
}

/** Formato según el contenido del archivo, sin fiarse de la extensión ni del tipo declarado. */
function detect(source) {
  if (source.length > 4 && source.readUIntBE(0, 3) === 0xffd8ff) return ['image/jpeg', cleanJpeg];
  if (source.subarray(0, 8).equals(PNG_SIGNATURE)) return ['image/png', cleanPng];
  if (source.length > 12 && ascii(source, 0, 4) === 'RIFF' && ascii(source, 8, 12) === 'WEBP') {
    return ['image/webp', cleanWebp];
  }
  throw new HttpError(415, 'UNSUPPORTED_IMAGE', 'La portada debe ser una imagen JPG, PNG o WebP');
}

/** Devuelve {buffer, contentType, width, height} de una imagen admitida y ya limpia; si no, lanza. */
export function cleanImage(source) {
  const [contentType, clean] = detect(source);
  const image = clean(source);
  const sides = [image.width, image.height];
  if (Math.min(...sides) < MIN_SIDE || Math.max(...sides) > MAX_SIDE) {
    throw new HttpError(
      422,
      'INVALID_IMAGE',
      `La imagen debe medir entre ${MIN_SIDE} y ${MAX_SIDE} píxeles por lado`,
    );
  }
  return { ...image, contentType };
}
