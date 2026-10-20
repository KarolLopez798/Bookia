// Formatea un importe en centavos con la moneda de GET /api/config (research R5)
export function formatPrice(cents, currency = 'MXN') {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency }).format(cents / 100);
}
