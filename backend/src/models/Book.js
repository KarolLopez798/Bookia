// Libro del catálogo, con referencias a Author, Genre y Publisher (data-model.md)
import mongoose from 'mongoose';
import { MAX_PRICE_CENTS } from './limits.js';
import { isValidIsbn, normalizeIsbn } from '../utils/isbn.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { TIMESTAMPS, isInteger, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;
export const MAX_AUTHORS = 10;
export const MIN_PUBLICATION_YEAR = 1450;

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'El título es obligatorio'],
      trim: true,
      minlength: [1, 'El título es obligatorio'],
      maxlength: [300, 'El título no puede superar 300 caracteres'],
    },
    author_ids: {
      type: [{ type: ObjectId, ref: 'Author' }],
      validate: [
        {
          validator: (ids) => ids.length >= 1 && ids.length <= MAX_AUTHORS,
          message: `Debe tener entre 1 y ${MAX_AUTHORS} autores`,
        },
        {
          validator: (ids) => new Set(ids.map(String)).size === ids.length,
          message: 'Un autor no puede repetirse',
        },
      ],
    },
    genre_id: { type: ObjectId, ref: 'Genre', required: [true, 'El género es obligatorio'] },
    // Opcional (FR-015): sin ISBN el campo no existe en el documento y el índice parcial no lo cuenta
    isbn: {
      type: String,
      set: (value) => (value == null || value === '' ? undefined : normalizeIsbn(value)),
      validate: { validator: isValidIsbn, message: 'ISBN no válido' },
    },
    // Precio de referencia opcional (FR-018); el precio de venta es el de cada librería
    price_cents: {
      type: Number,
      min: [0, 'El precio no puede ser negativo'],
      max: [MAX_PRICE_CENTS, 'El precio no puede superar $10,000.00'],
      validate: isInteger,
    },
    cover_url: {
      type: String,
      trim: true,
      maxlength: [500, 'La dirección de la portada no puede superar 500 caracteres'],
      match: [/^https:\/\/\S+$/, 'La portada debe ser una dirección https://'],
    },
    // V3: portada subida (archivo del bucket GridFS `covers`). Excluyente con cover_url
    cover_file_id: { type: ObjectId, default: null },
    created_by_store_id: { type: ObjectId, ref: 'Store', default: null },
    description: {
      type: String,
      trim: true,
      maxlength: [5000, 'La descripción no puede superar 5000 caracteres'],
    },
    publisher_id: { type: ObjectId, ref: 'Publisher', default: null },
    publication_year: {
      type: Number,
      min: [MIN_PUBLICATION_YEAR, `El año no puede ser anterior a ${MIN_PUBLICATION_YEAR}`],
      validate: [
        isInteger,
        {
          validator: (year) => year == null || year <= new Date().getFullYear() + 1,
          message: 'El año de publicación no puede ser posterior al año que viene',
        },
      ],
    },
    // Campos derivados para la búsqueda sin tildes (research R6); la API no los expone
    title_search: { type: String, required: true },
    author_search: { type: String, required: [true, 'Faltan los nombres de los autores'] },
    // Resúmenes derivados (research V2-R6, V2-R10 y V2-R11). Solo los escriben los servicios,
    // en la misma transacción que la operación que los cambia; la API no los acepta como entrada
    offer_prices: { type: [Number], default: [] },
    available_offers: { type: Number, default: 0, min: 0 },
    min_price_cents: { type: Number, default: null },
    favorites_count: { type: Number, default: 0, min: 0 },
    rating_avg: { type: Number, default: null },
    rating_users: { type: Number, default: 0, min: 0 },
    reviews_count: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: TIMESTAMPS,
    toJSON: jsonOptions(['title_search', 'author_search', 'offer_prices']),
  },
);

bookSchema.pre('validate', function setTitleSearch() {
  if (typeof this.title === 'string') this.title_search = normalizeSearch(this.title);
});

// Único solo entre los libros que tienen ISBN (research V2-R4)
bookSchema.index(
  { isbn: 1 },
  { unique: true, partialFilterExpression: { isbn: { $type: 'string' } }, name: 'isbn_unique' },
);
bookSchema.index({ genre_id: 1, title_search: 1 });
// T098: los listados desempatan por _id para paginar de forma estable; sin _id en el índice,
// el planificador prefería recorrer la colección entera y ordenar en memoria
bookSchema.index({ title_search: 1, _id: 1 });
bookSchema.index({ author_search: 1 });
bookSchema.index({ author_ids: 1, title_search: 1 });
bookSchema.index({ publisher_id: 1 });
bookSchema.index(
  { cover_file_id: 1 },
  { partialFilterExpression: { cover_file_id: { $type: 'objectId' } } },
);
bookSchema.index({ created_at: -1, _id: -1 });
bookSchema.index({ offer_prices: 1 });
bookSchema.index({ available_offers: 1, title_search: 1 });
bookSchema.index({ favorites_count: -1, title_search: 1, _id: 1 });
bookSchema.index({ rating_avg: -1, rating_users: -1, title_search: 1, _id: 1 });
// Recuento de Mejor calificados ({rating_users: {$gte: n}}), que el índice anterior no sirve
bookSchema.index({ rating_users: 1 });
// Sección Reseñas del panel (M6), ordenada por número de reseñas
bookSchema.index({ reviews_count: -1, title_search: 1, _id: 1 });

export const Book = mongoose.model('Book', bookSchema, 'books');
