// Revisión de un precio alto propuesto por una librería (T111): el precio de una oferta, al darla
// de alta o al subirlo, y el precio de referencia de un libro que propone. Solo hay una revisión
// pendiente por oferta o por libro; la decisión del administrador es final
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { MAX_PRICE_CENTS } from './limits.js';
import { TIMESTAMPS, isInteger } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;
// offer: store_price_cents de una oferta; reference: price_cents de un libro propuesto
export const PRICE_REVIEW_KINDS = ['offer', 'reference'];
export const PRICE_REVIEW_STATUSES = ['pending', 'approved', 'rejected'];
export const MAX_REJECTION_REASON = 200;

const priceField = {
  type: Number,
  min: [0, 'El precio no puede ser negativo'],
  max: [MAX_PRICE_CENTS, 'El precio no puede superar $10,000.00'],
  validate: isInteger,
};

const priceReviewSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: PRICE_REVIEW_KINDS, required: [true, 'El tipo es obligatorio'] },
    store_id: { type: ObjectId, ref: 'Store', required: [true, 'La librería es obligatoria'] },
    book_id: { type: ObjectId, ref: 'Book', required: [true, 'El libro es obligatorio'] },
    requested_by: { type: ObjectId, ref: 'User', default: null },
    requested_price_cents: { ...priceField, required: [true, 'El precio es obligatorio'] },
    // Precio publicado al pedir la revisión; null en un alta o en un precio de referencia
    previous_price_cents: { ...priceField, default: null },
    status: { type: String, enum: PRICE_REVIEW_STATUSES, default: 'pending' },
    rejection_reason: {
      type: String,
      trim: true,
      maxlength: [
        MAX_REJECTION_REASON,
        `El motivo no puede superar ${MAX_REJECTION_REASON} caracteres`,
      ],
      default: null,
    },
    decided_by: { type: ObjectId, ref: 'User', default: null },
    decided_at: { type: Date, default: null },
  },
  { timestamps: TIMESTAMPS },
);

// Una sola revisión pendiente por oferta (o por libro propuesto)
priceReviewSchema.index(
  { kind: 1, store_id: 1, book_id: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);
priceReviewSchema.index({ status: 1, created_at: -1 });
priceReviewSchema.index({ book_id: 1 });
priceReviewSchema.index({ store_id: 1 });

priceReviewSchema.plugin(ownerPolicy, { owners: { store_id: 'storeId' } });

export const PriceReview = mongoose.model('PriceReview', priceReviewSchema, 'price_reviews');
