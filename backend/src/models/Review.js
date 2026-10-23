// Reseña de un lector sobre un libro (FR-041 a FR-045, data-model.md § Review). Un lector puede
// publicar varias del mismo libro; para el promedio cuenta solo su última reseña visible
import mongoose from 'mongoose';
import { TIMESTAMPS, isInteger, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;

// visible; hidden (ocultada por moderación, M6); deleted (borrada por su autor: es final)
export const REVIEW_STATUSES = ['visible', 'hidden', 'deleted'];
export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const MAX_COMMENT_LENGTH = 2000;

const reviewSchema = new mongoose.Schema(
  {
    user_id: { type: ObjectId, ref: 'User', required: [true, 'El autor es obligatorio'] },
    book_id: { type: ObjectId, ref: 'Book', required: [true, 'El libro es obligatorio'] },
    // Copia del nombre visible al publicar; se actualiza si el autor cambia de nombre
    author_name: {
      type: String,
      required: [true, 'El nombre del autor es obligatorio'],
      trim: true,
      maxlength: [100, 'El nombre no puede superar 100 caracteres'],
    },
    rating: {
      type: Number,
      required: [true, 'La calificación es obligatoria'],
      min: [MIN_RATING, `La calificación mínima es ${MIN_RATING}`],
      max: [MAX_RATING, `La calificación máxima es ${MAX_RATING}`],
      validate: isInteger,
    },
    comment: {
      type: String,
      required: [true, 'El comentario es obligatorio'],
      trim: true,
      minlength: [1, 'El comentario es obligatorio'],
      maxlength: [
        MAX_COMMENT_LENGTH,
        `El comentario no puede superar ${MAX_COMMENT_LENGTH} caracteres`,
      ],
    },
    status: { type: String, enum: REVIEW_STATUSES, default: 'visible' },
    edited_at: { type: Date, default: null },
    hidden_at: { type: Date, default: null },
    hidden_by: { type: ObjectId, ref: 'User', default: null },
  },
  // created_at decide cuál es la reseña más reciente (D11): editar no lo cambia
  { timestamps: TIMESTAMPS, toJSON: jsonOptions() },
);

// Promedio por la última reseña de cada lector (research V2-R10)
reviewSchema.index({ book_id: 1, status: 1, user_id: 1, created_at: -1 });
// Listado público de un libro, de la más reciente a la más antigua
reviewSchema.index({ book_id: 1, status: 1, created_at: -1 });
// «Mis reseñas»
reviewSchema.index({ user_id: 1, created_at: -1 });

export const Review = mongoose.model('Review', reviewSchema, 'reviews');
