// Repaso diario de los trabajos periódicos, donde no hay un proceso siempre encendido (V3-R14). Lo
// llama el programador de la plataforma, que se identifica con CRON_SECRET
import { createHash, timingSafeEqual } from 'node:crypto';
import { ENV } from '../config/env.js';
import { runExpiration } from '../jobs/expireReservations.js';
import { purgeDeletedReviews } from '../jobs/purgeDeletedReviews.js';
import { asSystem } from '../security/requestContext.js';
import { purgeOrphanCovers } from '../services/coverStorage.js';
import { sendDueMessages } from '../services/outboundService.js';
import { notFound } from '../utils/httpError.js';

const TASKS = {
  reservations: () => runExpiration(),
  covers: () => purgeOrphanCovers(),
  reviews: () => purgeDeletedReviews(),
  // Al final: vencer reservas crea avisos
  messages: () => sendDueMessages(),
};

const digest = (text) => createHash('sha256').update(text).digest();

/** Sin la clave correcta, la ruta no existe. */
function assertScheduler(req) {
  const expected = ENV.CRON_SECRET && `Bearer ${ENV.CRON_SECRET}`;
  const received = req.get('authorization') ?? '';
  if (!expected || !timingSafeEqual(digest(received), digest(expected))) {
    throw notFound('Ruta no encontrada');
  }
}

/** Un fallo en una tarea no impide las demás. */
export const runDailyTasks = asSystem('repaso diario', async (req, res) => {
  assertScheduler(req);
  const result = {};
  let failed = false;
  for (const [name, run] of Object.entries(TASKS)) {
    try {
      result[name] = await run();
    } catch (error) {
      failed = true;
      result[name] = null;
      console.error(`Repaso diario: falló ${name}:`, error);
    }
  }
  res.status(failed ? 500 : 200).json(result);
});
