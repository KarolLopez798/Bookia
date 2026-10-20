// Usuario con cuenta (data-model.md). La contraseña solo se guarda como hash bcrypt (FR-008)
import mongoose from 'mongoose';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

export const ROLES = ['user', 'admin'];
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
  },
  {
    timestamps: TIMESTAMPS,
    toJSON: jsonOptions(['password_hash', 'failed_login_count', 'locked_until']),
  },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });

export const User = mongoose.model('User', userSchema, 'users');

/** Representación pública de la sesión: UserMe del contrato. */
export const toUserMe = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
});
