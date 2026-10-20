// Disponibilidad de un libro en un establecimiento: stock y precio propio (FR-019, FR-020)
import mongoose from 'mongoose';
import { TIMESTAMPS, isInteger } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;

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
      validate: isInteger,
    },
    store_price_cents: {
      type: Number,
      default: null,
      min: [0, 'El precio no puede ser negativo'],
      validate: isInteger,
    },
    // Solo lo modifican las operaciones de reserva (historia 5)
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

export const StoreBook = mongoose.model('StoreBook', storeBookSchema, 'store_books');

/** Unidades disponibles: stock menos reservas activas. */
export const availableOf = (storeBook) => storeBook.stock - storeBook.reserved_count;

/** Precio efectivo en la tienda: el propio o, si no tiene, el de referencia del libro. */
export const effectivePriceOf = (storeBook, book) =>
  storeBook.store_price_cents ?? book.price_cents;
