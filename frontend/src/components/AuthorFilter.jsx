// Filtro por autor (FR-010): busca autores existentes y elige uno (sin alta en línea)
import { listAuthors } from '../services/authorsService.js';
import { EntityPicker } from './EntityPicker.jsx';

export function AuthorFilter({ value, onChange }) {
  return <EntityPicker label="Autor" value={value} onChange={onChange} search={listAuthors} />;
}
