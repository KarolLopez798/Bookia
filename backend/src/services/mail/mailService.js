// Adaptador de correo (research V3-R2). MAIL_TRANSPORT elige cómo se envía:
//   brevo: API de Brevo · console: lo escribe en la consola (desarrollo) ·
//   memory: lo guarda en sentMails (pruebas) · none: no se envía correo
import { ENV } from '../../config/env.js';
import { sendWithBrevo } from './brevoTransport.js';

/** Correos del transporte memory, para las pruebas. */
export const sentMails = [];

export const TRANSPORTS = {
  brevo: sendWithBrevo,
  console: async ({ to, subject, text }) =>
    console.info(`\n--- Correo para ${to} ---\n${subject}\n\n${text}\n---\n`),
  memory: async (mail) => void sentMails.push(mail),
};

export const isMailEnabled = () => ENV.MAIL_TRANSPORT !== 'none';

/** Envía {to, subject, text, html}; lanza si el transporte falla. */
export async function sendMail(mail) {
  const transport = TRANSPORTS[ENV.MAIL_TRANSPORT];
  if (!transport) throw new Error('El envío de correo está desactivado');
  await transport(mail);
}
