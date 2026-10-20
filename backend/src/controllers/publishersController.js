// Editoriales
import { Publisher } from '../models/Publisher.js';
import { createNamedResourceController } from './namedResourceController.js';

export const publishersController = createNamedResourceController({
  Model: Publisher,
  entityType: 'publisher',
  bookField: 'publisher_id',
  notFoundMessage: 'Editorial no encontrada',
  inUseCode: 'PUBLISHER_IN_USE',
});
