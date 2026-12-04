// Usuario con cuenta (data-model.md). La contraseña solo se guarda como hash bcrypt (FR-008)
import mongoose from 'mongoose';
import { isEmailConfirmed } from '../utils/emailConfirmed.js';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS, isInteger, jsonOptions } from './schemaOptions.js';

// user = lector (registro público), store = cuenta de librería aprobada, admin = solo por seed
export const ROLES = ['user', 'store', 'admin'];
export const USER_STATUSES = ['active', 'disabled'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'El nombre es obligatorio'],
      trim: true,
      minlength: [1, 'El nombre es obligatorio'],
      maxlength: [100, 'El nombre no puede superar 100 caracteres'],
    },
    email: {
      type: String,
      required: [true, 'El correo es obligatorio'],
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Correo no válido'],
    },
    password_hash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'user' },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    failed_login_count: { type: Number, default: 0 },
    locked_until: { type: Date, default: null },
    active_reservations: { type: Number, default: 0, min: 0 },
    // Viaja en el JWT como `ver`; al cambiar la contraseña se incrementa e invalida las demás
    // sesiones (research V2-R2)
    token_version: { type: Number, default: 0, min: 0, validate: isInteger },
    // V3: null hasta que abre el enlace del correo (FR-012)
    email_verified_at: { type: Date, default: null },
    // V3: recibe también por correo sus avisos internos (FR-007)
    notify_email: { type: Boolean, default: true },
    // Interno: serializa los cambios que afectan a los administradores (research V3-R1)
    admin_lock: { type: Number, default: 0 },
  },
  {
    timestamps: TIMESTAMPS,
    toJSON: jsonOptions([
      'password_hash',
      'failed_login_count',
      'locked_until',
      'token_version',
      'admin_lock',
    ]),
  },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });
// Orden del listado de la gestión de usuarios (V3)
userSchema.index({ created_at: -1, _id: -1 });

userSchema.plugin(ownerPolicy, { owners: { _id: 'userId' } });

export const User = mongoose.model('User', userSchema, 'users');

/**
 * Representación pública de la sesión: UserMe del contrato. `store` solo existe en las cuentas
 * de librería con establecimiento (utils/userMe.js lo resuelve).
 */
export const toUserMe = (user, store = null) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  email_verified: isEmailConfirmed(user),
  store: store ? { id: String(store._id), name: store.name, status: store.status } : null,
});
