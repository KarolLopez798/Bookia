// Topes de inventario y precio (fase 7b, T109 a T111; decisiones del usuario del 2026-10-23)
export const MAX_STOCK = 50;
/** $10,000.00 en centavos: ningún precio (oferta ni referencia) puede superarlo (T110). */
export const MAX_PRICE_CENTS = 1_000_000;
/** $3,000.00 en centavos: por encima, el precio de una librería pasa por revisión (T111). */
export const PRICE_REVIEW_THRESHOLD_CENTS = 300_000;
