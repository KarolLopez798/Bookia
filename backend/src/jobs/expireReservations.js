// Job de vencimiento de reservas dentro del proceso de la API (FR-032, SC-006, research V2-R8).
// Cada EXPIRATION_INTERVAL_MS vence, en lotes de 100, las reservas activas con el plazo cumplido.
// Usa la misma transición condicional que el vencimiento al leer, así que es idempotente
import { ENV } from '../config/env.js';
import { expireAllOverdue } from '../services/reservationService.js';
import { startIntervalJob } from './intervalJob.js';

/** Vence todas las reservas con expires_at ≤ now. Devuelve cuántas pasaron a vencidas. */
export function runExpiration(now = new Date()) {
  return expireAllOverdue({}, now);
}

/** Arranca el job; devuelve {stop} para pararlo en el cierre controlado del servidor. */
export function startExpirationJob({ intervalMs = ENV.EXPIRATION_INTERVAL_MS } = {}) {
  return startIntervalJob({
    intervalMs,
    errorMessage: 'No se pudieron vencer las reservas:',
    run: async () => {
      const expired = await runExpiration();
      if (expired > 0) console.info(`Reservas vencidas: ${expired}`);
    },
  });
}
