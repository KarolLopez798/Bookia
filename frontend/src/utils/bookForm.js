// Estado, validación en el cliente y cuerpo de la petición del formulario de libro.
// La validación definitiva (ISBN con dígito de control, referencias, duplicados…) la hace la API.
import { coverFileId } from '../services/coversService.js';
import { centsToInput, parseCappedPrice } from './priceInput.js';

export const MAX_AUTHORS = 10;
const MIN_YEAR = 1450;
const ISBN_SHAPE = /^(\d{9}[\dX]|\d{13})$/i;
const COVER_SHAPE = /^https:\/\/\S+$/;

export const emptyBookForm = () => ({
  title: '',
  authors: [],
  genre_id: '',
  publisher: null,
  isbn: '',
  price: '',
  cover_file_id: null,
  cover_url: '',
  publication_year: '',
  description: '',
});

/** Valores del formulario a partir del BookDetail de la API. */
export const bookToForm = (book) => ({
  title: book.title,
  authors: book.authors,
  genre_id: book.genre?.id ?? '',
  publisher: book.publisher,
  isbn: book.isbn ?? '',
  price: centsToInput(book.price_cents),
  // Una portada subida (V3) se conserva por su id; una externa, por su dirección
  cover_file_id: coverFileId(book.cover_url),
  cover_url: coverFileId(book.cover_url) ? '' : (book.cover_url ?? ''),
  publication_year: book.publication_year == null ? '' : String(book.publication_year),
  description: book.description ?? '',
});

/** Errores por campo, con las mismas claves que usa la API en error.details. */
export function validateBookForm(values) {
  const errors = {};
  if (!values.title.trim()) errors.title = 'Es obligatorio';
  if (values.authors.length === 0) errors.author_ids = 'Indica al menos un autor';
  if (!values.genre_id) errors.genre_id = 'Elige una categoría';

  // ISBN y precio de referencia son opcionales en V2 (FR-015 y FR-018)
  const isbn = values.isbn.replace(/[\s-]/g, '');
  if (isbn && !ISBN_SHAPE.test(isbn)) errors.isbn = 'El ISBN debe tener 10 o 13 caracteres';

  const price = parseCappedPrice(values.price);
  if (price.error) errors.price_cents = price.error;

  const cover = values.cover_url.trim();
  if (cover && !COVER_SHAPE.test(cover)) {
    errors.cover_url = 'La portada debe ser una dirección https://';
  }

  const year = values.publication_year.trim();
  const maxYear = new Date().getFullYear() + 1;
  if (year && (!/^\d{1,4}$/.test(year) || Number(year) < MIN_YEAR || Number(year) > maxYear)) {
    errors.publication_year = `Escribe un año entre ${MIN_YEAR} y ${maxYear}`;
  }
  return errors;
}

/**
 * BookInput del contrato. Al crear se omiten los opcionales vacíos; al editar se envían todos
 * y los vacíos quitan el valor (null, o descripción vacía).
 */
export function bookFormToInput(values, { isEdit = false, confirmDistinct = false } = {}) {
  const input = {
    title: values.title.trim(),
    author_ids: values.authors.map((author) => author.id),
    genre_id: values.genre_id,
  };
  const optional = {
    isbn: values.isbn.trim() || null,
    price_cents: parseCappedPrice(values.price).cents ?? null,
    cover_url: values.cover_url.trim() || null,
    cover_file_id: values.cover_file_id ?? null,
    publisher_id: values.publisher?.id ?? null,
    publication_year: values.publication_year.trim() ? Number(values.publication_year) : null,
  };
  const description = values.description.trim();
  if (isEdit) {
    Object.assign(input, optional, { description });
  } else {
    for (const [key, value] of Object.entries(optional)) if (value !== null) input[key] = value;
    if (description) input.description = description;
    if (confirmDistinct) input.confirm_distinct = true;
  }
  return input;
}

/**
 * Errores de la API por campo: details de un 400 o el ISBN duplicado (409 ISBN_TAKEN).
 * POSSIBLE_DUPLICATES no es un error de campo: lo muestra BookDuplicatesNotice.
 */
export function apiFieldErrors(error) {
  if (error?.code === 'ISBN_TAKEN') return { isbn: error.message };
  if (!Array.isArray(error?.details)) return {};
  const errors = {};
  for (const { field, message } of error.details) {
    const key = field.split('.')[0];
    errors[key] ??= message;
  }
  return errors;
}
