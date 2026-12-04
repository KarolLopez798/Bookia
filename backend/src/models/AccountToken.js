// Enlace de un solo uso para cambiar la contraseña o verificar el correo (V3, data-model.md
// § AccountToken). Solo se guarda su hash: quien lea la base no puede usar los enlaces
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS } from './schemaOptions.js';

export const TOKEN_PURPOSES = ['password_reset', 'email_verification'];
const RETENTION_SECONDS = 7 * 24 * 60 * 60;

const accountTokenSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: TOKEN_PURPOSES, required: true },
    token_hash: { type: String, required: true },
    expires_at: { type: Date, required: true },
    used_at: { type: Date, default: null },
  },
  { timestamps: TIMESTAMPS },
);

accountTokenSchema.index({ token_hash: 1 }, { unique: true });
accountTokenSchema.index({ user_id: 1, purpose: 1 });
accountTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: RETENTION_SECONDS });

accountTokenSchema.plugin(ownerPolicy, { internal: true });

export const AccountToken = mongoose.model('AccountToken', accountTokenSchema, 'account_tokens');
