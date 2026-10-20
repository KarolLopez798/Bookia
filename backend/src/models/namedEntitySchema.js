// Esquema compartido por las entidades que solo tienen nombre: autores y editoriales
import mongoose from 'mongoose';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

export function createNamedEntitySchema() {
  const schema = new mongoose.Schema(
    {
      name: {
        type: String,
        required: [true, 'El nombre es obligatorio'],
        trim: true,
        minlength: [1, 'El nombre es obligatorio'],
        maxlength: [200, 'El nombre no puede superar 200 caracteres'],
      },
      // Nombre normalizado: sirve para la búsqueda y para impedir duplicados (FR-013b)
      name_search: { type: String, required: true },
    },
    { timestamps: TIMESTAMPS, toJSON: jsonOptions(['name_search', 'created_at', 'updated_at']) },
  );

  schema.pre('validate', function setNameSearch() {
    if (typeof this.name === 'string') this.name_search = normalizeSearch(this.name);
  });

  schema.index({ name_search: 1 }, { unique: true });
  return schema;
}
