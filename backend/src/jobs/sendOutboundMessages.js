// Envía cada OUTBOUND_INTERVAL_MS los avisos externos pendientes (V3, SC-002; research V3-R3)
import { ENV } from '../config/env.js';
import { sendDueMessages } from '../services/outboundService.js';
import { startIntervalJob } from './intervalJob.js';

export function startOutboundJob({ intervalMs = ENV.OUTBOUND_INTERVAL_MS } = {}) {
  return startIntervalJob({
    intervalMs,
    errorMessage: 'No se pudieron enviar los avisos externos:',
    run: () => sendDueMessages(),
  });
}
