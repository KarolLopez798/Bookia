// Estado, validación en el cliente y cuerpo de la petición del formulario de libro (T063).
// La validación definitiva (ISBN con dígito de control, referencias…) la hace la API.
import { centsToInput, parsePrice } from './priceInput.js';

export const MAX_AUTHORS = 10;
const MIN_YEAR = 1450;
const ISBN_SHAPE = /^(\d{9}[\dX]|\d{13})$/i;

export const emptyBookForm = () => ({
  title: '',
  authors: [],
  genre_id: '',
  publisher: null,
  isbn: '',
  price: '',
  publication_year: '',
  description: '',
});

/** Valores del formulario a partir del BookDetail de la API. */
export const bookToForm = (book) => ({
  title: book.title,
  authors: book.authors,
  genre_id: book.genre?.id ?? '',
  publisher: book.publisher,
  isbn: book.isbn,
  price: centsToInput(book.price_cents),
  publication_year: book.publication_year == null ? '' : String(book.publication_year),
  description: book.description ?? '',
});

/** Errores por campo, con las mismas claves que usa la API en error.details. */
export function validateBookForm(values) {
  const errors = {};
  if (!values.title.trim()) errors.title = 'Es obligatorio';
  if (values.authors.length === 0) errors.author_ids = 'Indica al menos un autor';
  if (!values.genre_id) errors.genre_id = 'Elige un género';

  const isbn = values.isbn.replace(/[\s-]/g, '');
  if (!isbn) errors.isbn = 'Es obligatorio';
  else if (!ISBN_SHAPE.test(isbn)) errors.isbn = 'El ISBN debe tener 10 o 13 caracteres';

  const price = parsePrice(values.price);
  if (price.empty) errors.price_cents = 'Es obligatorio';
  else if (price.error) errors.price_cents = price.error;

  const year = values.publication_year.trim();
  const maxYear = new Date().getFullYear() + 1;
  if (year && (!/^\d{1,4}$/.test(year) || Number(year) < MIN_YEAR || Number(year) > maxYear)) {
    errors.publication_year = `Escribe un año entre ${MIN_YEAR} y ${maxYear}`;
  }
  return errors;
}

/**
 * BookInput del contrato. Al crear se omiten los opcionales vacíos; al editar se envían todos
 * y los vacíos quitan el valor (publisher_id y publication_year a null, descripción vacía).
 */
export function bookFormToInput(values, { isEdit = false } = {}) {
  const input = {
    title: values.title.trim(),
    author_ids: values.authors.map((author) => author.id),
    genre_id: values.genre_id,
    isbn: values.isbn.trim(),
    price_cents: parsePrice(values.price).cents,
  };
  const description = values.description.trim();
  const year = values.publication_year.trim();
  if (isEdit) {
    input.description = description;
    input.publisher_id = values.publisher?.id ?? null;
    input.publication_year = year ? Number(year) : null;
  } else {
    if (description) input.description = description;
    if (values.publisher) input.publisher_id = values.publisher.id;
    if (year) input.publication_year = Number(year);
  }
  return input;
}

/** Errores de la API por campo: details de un 400 o el ISBN duplicado (409 ISBN_TAKEN). */
export function apiFieldErrors(error) {
  if (error?.code === 'ISBN_TAKEN') return { isbn: error.message };
  const errors = {};
  for (const { field, message } of error?.details ?? []) {
    const key = field.split('.')[0];
    errors[key] ??= message;
  }
  return errors;
}
