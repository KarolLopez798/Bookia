// Validación de autores y editoriales (contracts/rest-api.md § Autores y editoriales)
import { z } from 'zod';
import { paginationQuerySchema, requiredText, searchTermSchema } from './common.js';

export const listNamedQuerySchema = paginationQuerySchema.extend({ q: searchTermSchema });

export const namedEntityBodySchema = z.strictObject({ name: requiredText(200) });
