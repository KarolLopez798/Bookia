// Favorito: marca de un lector sobre un libro, como mucho una por libro (FR-039, data-model.md).
// Cada alta o baja efectiva ajusta Book.favorites_count en la misma transacción (research V2-R11)
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;

const favoriteSchema = new mongoose.Schema(
  {
    user_id: { type: ObjectId, ref: 'User', required: [true, 'El lector es obligatorio'] },
    book_id: { type: ObjectId, ref: 'Book', required: [true, 'El libro es obligatorio'] },
  },
  // Un favorito no se edita: solo se crea o se borra
  { timestamps: { createdAt: 'created_at', updatedAt: false }, toJSON: jsonOptions() },
);

favoriteSchema.index({ user_id: 1, book_id: 1 }, { unique: true });
favoriteSchema.index({ book_id: 1 });

favoriteSchema.plugin(ownerPolicy, { owners: { user_id: 'userId' } });

export const Favorite = mongoose.model('Favorite', favoriteSchema, 'favorites');
