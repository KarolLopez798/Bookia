// Envío por la API HTTP de Brevo (research V3-R2), sin dependencias
import { ENV } from '../../config/env.js';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10000;

export async function sendWithBrevo({ to, subject, text, html }) {
  const response = await fetch(BREVO_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'api-key': ENV.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Bookia', email: ENV.MAIL_FROM },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });
  if (!response.ok) {
    // Solo el código de Brevo: su mensaje puede repetir la dirección del destinatario
    const { code } = await response.json().catch(() => ({}));
    throw new Error(`Brevo respondió ${response.status}${code ? ` (${code})` : ''}`);
  }
}
