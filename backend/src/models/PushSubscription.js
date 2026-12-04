// Navegador que aceptó recibir avisos push (V3, data-model.md § PushSubscription)
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

const pushSubscriptionSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    endpoint: { type: String, required: true, maxlength: 1000 },
    user_agent: { type: String, trim: true, maxlength: 300, default: null },
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions() },
);

// Un navegador tiene un solo dueño: si otra cuenta lo activa, la suscripción pasa a ser suya
pushSubscriptionSchema.index({ endpoint: 1 }, { unique: true });
pushSubscriptionSchema.index({ user_id: 1, created_at: 1 });

pushSubscriptionSchema.plugin(ownerPolicy, { owners: { user_id: 'userId' } });

export const PushSubscription = mongoose.model(
  'PushSubscription',
  pushSubscriptionSchema,
  'push_subscriptions',
);
