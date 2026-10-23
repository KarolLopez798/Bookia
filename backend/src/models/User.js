// Usuario con cuenta (data-model.md). La contraseña solo se guarda como hash bcrypt (FR-008)
import mongoose from 'mongoose';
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
  },
  {
    timestamps: TIMESTAMPS,
    toJSON: jsonOptions(['password_hash', 'failed_login_count', 'locked_until', 'token_version']),
  },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });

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
  store: store ? { id: String(store._id), name: store.name, status: store.status } : null,
});
