// Autor: colección independiente referenciada desde Book.author_ids (FR-013a)
import mongoose from 'mongoose';
import { createNamedEntitySchema } from './namedEntitySchema.js';

export const Author = mongoose.model('Author', createNamedEntitySchema(), 'authors');
