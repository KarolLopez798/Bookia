// Genera las claves VAPID de los avisos push para copiarlas en backend/.env. Cambiarlas después
// invalida las suscripciones existentes. Uso: npm run vapid:keys
import { generateVapidKeys } from '../services/push/vapid.js';

const { publicKey, privateKey } = generateVapidKeys();
console.info(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}`);
