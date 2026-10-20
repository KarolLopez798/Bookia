// Editorial: colección independiente referenciada desde Book.publisher_id (FR-013a)
import mongoose from 'mongoose';
import { createNamedEntitySchema } from './namedEntitySchema.js';

export const Publisher = mongoose.model('Publisher', createNamedEntitySchema(), 'publishers');
