// Conversión entre el importe que escribe el administrador (pesos) y los centavos de la API
// (FR-015: mayor o igual que cero y con un máximo de dos decimales)
const PRICE_PATTERN = /^\d+([.,]\d{1,2})?$/;

export const PRICE_ERROR = 'Escribe un importe mayor o igual que 0, con hasta 2 decimales';

/** Devuelve {empty: true}, {cents} o {error}. Acepta "329", "329.5" y "329,50". */
export function parsePrice(text) {
  const value = String(text ?? '').trim();
  if (!value) return { empty: true };
  if (!PRICE_PATTERN.test(value)) return { error: PRICE_ERROR };
  const [pesos, decimals = ''] = value.replace(',', '.').split('.');
  return { cents: Number(pesos) * 100 + Number(decimals.padEnd(2, '0')) };
}

// Topes de backend/src/models/limits.js (T110): ningún precio puede superar $10,000.00
export const MAX_PRICE_CENTS = 1_000_000;
export const MAX_PRICE_ERROR = 'El precio no puede superar $10,000.00';

// Umbral de backend/src/models/limits.js (T111): por encima, el precio de una librería espera la
// revisión del administrador antes de publicarse
export const PRICE_REVIEW_THRESHOLD_CENTS = 300_000;
export const PRICE_REVIEW_NOTICE =
  'Los precios de más de $3,000.00 los revisa el administrador antes de publicarse.';

/** Como parsePrice, y además rechaza los precios por encima de MAX_PRICE_CENTS (T110). */
export function parseCappedPrice(text) {
  const parsed = parsePrice(text);
  return parsed.cents > MAX_PRICE_CENTS ? { error: MAX_PRICE_ERROR } : parsed;
}

/** Centavos de la API a texto editable ("32900" → "329.00"); null o undefined → "". */
export function centsToInput(cents) {
  return cents === null || cents === undefined ? '' : (cents / 100).toFixed(2);
}
