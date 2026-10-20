// Escapa los caracteres especiales para que el término se busque de forma literal
export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Construye una regex de coincidencia parcial a partir de un término ya normalizado. */
export function containsRegExp(normalizedTerm) {
  return new RegExp(escapeRegExp(normalizedTerm));
}
