// Sustituye al trabajo periódico de los avisos externos donde no hay un proceso siempre encendido
// (V3-R14): tras cada petición que cambia algo se envían los correos y avisos push pendientes. Las
// lecturas también los repasan de vez en cuando, y así salen los reintentos
import { once } from 'node:events';
import { sendDueMessages } from '../services/outboundService.js';
import { backgroundSettled } from '../utils/background.js';

const SWEEP_INTERVAL_MS = 30_000;
// Cada envío puede tardar 10 s y la función se corta a los 60
const MAX_MESSAGES = 20;

export function deliverAfterResponse(waitUntil) {
  let lastSweep = 0;

  async function deliver(res) {
    await once(res, 'close');
    await backgroundSettled();
    await sendDueMessages(new Date(), MAX_MESSAGES);
  }

  return function deliverMessages(req, res, next) {
    const now = Date.now();
    if (req.method !== 'GET' || now - lastSweep >= SWEEP_INTERVAL_MS) {
      lastSweep = now;
      waitUntil(
        deliver(res).catch((error) =>
          console.error('No se pudieron enviar los avisos externos:', error),
        ),
      );
    }
    next();
  };
}
