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

/** Centavos de la API a texto editable ("32900" → "329.00"); null o undefined → "". */
export function centsToInput(cents) {
  return cents === null || cents === undefined ? '' : (cents / 100).toFixed(2);
}
