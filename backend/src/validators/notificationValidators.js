// Validación de los avisos: listado y canales externos (contracts/rest-api.md § Avisos externos)
import { z } from 'zod';
import { isAllowedPushEndpoint } from '../services/push/pushSender.js';

export const notificationSettingsSchema = z.strictObject({ email: z.boolean() });

export const pushSubscriptionSchema = z.strictObject({
  endpoint: z
    .string()
    .max(1000)
    .refine(isAllowedPushEndpoint, 'La dirección no es de un servicio push admitido'),
});
