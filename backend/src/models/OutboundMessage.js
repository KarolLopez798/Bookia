// Cola de avisos externos (V3, research V3-R3). Guarda a quién y por qué avisar, nunca el texto, la
// dirección ni un enlace de cuenta: todo eso se resuelve al enviar
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;
export const OUTBOUND_CHANNELS = ['email', 'push'];
// skipped: ya no hacía falta enviarlo (canal apagado, cuenta desactivada, suscripción borrada)
export const OUTBOUND_STATUSES = ['pending', 'sent', 'failed', 'skipped'];
export const MAX_ATTEMPTS = 5;
const RETENTION_SECONDS = 30 * 24 * 60 * 60;

const outboundMessageSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: OUTBOUND_CHANNELS, required: true },
    user_id: { type: ObjectId, ref: 'User', required: true },
    // 'notification' o un correo de cuenta (password_reset, email_verification)
    kind: { type: String, required: true },
    notification_id: { type: ObjectId, ref: 'Notification', default: null },
    subscription_id: { type: ObjectId, ref: 'PushSubscription', default: null },
    status: { type: String, enum: OUTBOUND_STATUSES, default: 'pending' },
    attempts: { type: Number, default: 0, min: 0, max: MAX_ATTEMPTS },
    next_attempt_at: { type: Date, default: () => new Date() },
    last_error: { type: String, maxlength: 500, default: null },
    // Los correos de cuenta van antes que los avisos
    priority: { type: Number, default: 0 },
  },
  { timestamps: TIMESTAMPS },
);

outboundMessageSchema.index({ status: 1, priority: -1, next_attempt_at: 1 });
outboundMessageSchema.index({ updated_at: 1 }, { expireAfterSeconds: RETENTION_SECONDS });

outboundMessageSchema.plugin(ownerPolicy, { internal: true });

export const OutboundMessage = mongoose.model(
  'OutboundMessage',
  outboundMessageSchema,
  'outbound_messages',
);
