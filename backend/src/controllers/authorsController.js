// Autores: al renombrar uno se actualiza la búsqueda por autor de sus libros (FR-013c)
import { Author } from '../models/Author.js';
import { refreshAuthorSearch } from '../services/bookRefsService.js';
import { createNamedResourceController } from './namedResourceController.js';

export const authorsController = createNamedResourceController({
  Model: Author,
  entityType: 'author',
  bookField: 'author_ids',
  notFoundMessage: 'Autor no encontrado',
  inUseCode: 'AUTHOR_IN_USE',
  onRename: refreshAuthorSearch,
});
