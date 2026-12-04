// Disponibilidad de un libro en un establecimiento: stock y precio propio (FR-019, FR-020)
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { MAX_PRICE_CENTS, MAX_STOCK } from './limits.js';
import { TIMESTAMPS, isInteger } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;
export const ITEM_CONDITIONS = ['new', 'used'];

const storeBookSchema = new mongoose.Schema(
  {
    store_id: {
      type: ObjectId,
      ref: 'Store',
      required: [true, 'El establecimiento es obligatorio'],
    },
    book_id: { type: ObjectId, ref: 'Book', required: [true, 'El libro es obligatorio'] },
    stock: {
      type: Number,
      required: [true, 'El stock es obligatorio'],
      min: [0, 'El stock no puede ser negativo'],
      max: [MAX_STOCK, `El stock no puede superar ${MAX_STOCK} unidades`],
      validate: isInteger,
    },
    // Precio de venta de la librería: obligatorio en V2 (FR-021)
    store_price_cents: {
      type: Number,
      required: [true, 'El precio es obligatorio'],
      min: [0, 'El precio no puede ser negativo'],
      max: [MAX_PRICE_CENTS, 'El precio no puede superar $10,000.00'],
      validate: isInteger,
    },
    // Ficha local de la librería; no altera la ficha global del libro (FR-021)
    local_description: {
      type: String,
      trim: true,
      maxlength: [2000, 'La descripción local no puede superar 2000 caracteres'],
    },
    edition_notes: {
      type: String,
      trim: true,
      maxlength: [300, 'Las notas de la edición no pueden superar 300 caracteres'],
    },
    item_condition: { type: String, enum: ITEM_CONDITIONS, default: 'new' },
    // T111: false mientras una oferta nueva espera la aprobación de su precio; entonces no se
    // muestra al público ni se puede reservar. Las ofertas anteriores no tienen el campo (listadas)
    is_listed: { type: Boolean, default: true },
    // Precio que espera la revisión del administrador; mientras tanto se publica store_price_cents
    pending_price_cents: {
      type: Number,
      default: null,
      min: [0, 'El precio no puede ser negativo'],
      max: [MAX_PRICE_CENTS, 'El precio no puede superar $10,000.00'],
      validate: isInteger,
    },
    // Unidades retenidas por reservas aceptadas (research V2-R7); solo lo modifican las reservas
    reserved_count: {
      type: Number,
      default: 0,
      min: [0, 'Las unidades reservadas no pueden ser negativas'],
      validate: isInteger,
    },
  },
  { timestamps: TIMESTAMPS },
);

// Invariante 0 ≤ reserved_count ≤ stock (FR-020a)
storeBookSchema.pre('validate', function checkReservedCount() {
  if (this.reserved_count > this.stock) {
    this.invalidate('stock', 'El stock no puede ser menor que las unidades reservadas');
  }
});

storeBookSchema.index({ store_id: 1, book_id: 1 }, { unique: true });
storeBookSchema.index({ book_id: 1 });

storeBookSchema.plugin(ownerPolicy, { owners: { store_id: 'storeId' }, publicRead: true });

export const StoreBook = mongoose.model('StoreBook', storeBookSchema, 'store_books');

/** Filtro de las ofertas visibles para el público (T111): las anteriores no tienen is_listed. */
export const listedOfferFilter = () => ({ is_listed: mongoose.trusted({ $ne: false }) });

/** Unidades disponibles: stock menos reservas activas. */
export const availableOf = (storeBook) => storeBook.stock - storeBook.reserved_count;

/** Precio de venta en la tienda. En V2 siempre es el de la librería; `book` queda por compatibilidad. */
export const effectivePriceOf = (storeBook, book) =>
  storeBook.store_price_cents ?? book?.price_cents ?? null;
