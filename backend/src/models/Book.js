// Libro del catálogo, con referencias a Author, Genre y Publisher (data-model.md)
import mongoose from 'mongoose';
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
    isbn: {
      type: String,
      required: [true, 'El ISBN es obligatorio'],
      set: normalizeIsbn,
      validate: { validator: isValidIsbn, message: 'ISBN no válido' },
    },
    price_cents: {
      type: Number,
      required: [true, 'El precio es obligatorio'],
      min: [0, 'El precio no puede ser negativo'],
      validate: isInteger,
    },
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
  },
  {
    timestamps: TIMESTAMPS,
    toJSON: jsonOptions(['title_search', 'author_search']),
  },
);

bookSchema.pre('validate', function setTitleSearch() {
  if (typeof this.title === 'string') this.title_search = normalizeSearch(this.title);
});

bookSchema.index({ isbn: 1 }, { unique: true });
bookSchema.index({ genre_id: 1, title_search: 1 });
bookSchema.index({ title_search: 1 });
bookSchema.index({ author_search: 1 });
bookSchema.index({ author_ids: 1, title_search: 1 });
bookSchema.index({ publisher_id: 1 });

export const Book = mongoose.model('Book', bookSchema, 'books');
