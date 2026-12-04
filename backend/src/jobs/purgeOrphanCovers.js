// Borra cada hora las portadas subidas que nadie llegó a usar (V3, research V3-R7)
import { purgeOrphanCovers } from '../services/coverStorage.js';
import { startIntervalJob } from './intervalJob.js';

const HOUR_MS = 60 * 60 * 1000;

export function startCoverPurgeJob({ intervalMs = HOUR_MS } = {}) {
  return startIntervalJob({
    intervalMs,
    errorMessage: 'No se pudieron borrar las portadas sin usar:',
    run: () => purgeOrphanCovers(),
  });
}
