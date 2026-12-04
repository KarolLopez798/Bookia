// Escapa los caracteres especiales para que el término se busque de forma literal
export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const ACCENTED = { a: 'áàäâã', e: 'éèëê', i: 'íìïî', o: 'óòöôõ', u: 'úùüû', n: 'ñ', c: 'ç' };

/**
 * Coincidencia parcial sin tildes ni mayúsculas sobre un campo que no está normalizado. El término
 * debe venir ya normalizado (normalizeSearch).
 */
export function accentInsensitiveRegExp(normalizedTerm) {
  const pattern = escapeRegExp(normalizedTerm).replace(
    /[aeiounc]/g,
    (letter) => `[${letter}${ACCENTED[letter]}]`,
  );
  return new RegExp(pattern, 'i');
}

/** Construye una regex de coincidencia parcial a partir de un término ya normalizado. */
export function containsRegExp(normalizedTerm) {
  return new RegExp(escapeRegExp(normalizedTerm));
}
