import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/services/apiClient.js';
import {
  apiFieldErrors,
  bookFormToInput,
  bookToForm,
  emptyBookForm,
  validateBookForm,
} from '../../src/utils/bookForm.js';
import { bookDetail } from '../fixtures.js';

const validForm = () => ({
  ...emptyBookForm(),
  title: ' Rayuela ',
  authors: [{ id: 'a1', name: 'Julio Cortázar' }],
  genre_id: 'g1',
  isbn: '978-84-376-0457-2',
  price: '329',
});

describe('validateBookForm', () => {
  it('acepta un formulario completo', () => {
    expect(validateBookForm(validForm())).toEqual({});
  });

  it('exige los campos obligatorios', () => {
    expect(validateBookForm(emptyBookForm())).toEqual({
      title: 'Es obligatorio',
      author_ids: 'Indica al menos un autor',
      genre_id: 'Elige un género',
      isbn: 'Es obligatorio',
      price_cents: 'Es obligatorio',
    });
  });

  it('comprueba la forma del ISBN, el precio y el año', () => {
    const errors = validateBookForm({
      ...validForm(),
      isbn: '978-84',
      price: '-3',
      publication_year: '1200',
    });
    expect(Object.keys(errors).sort()).toEqual(['isbn', 'price_cents', 'publication_year']);
    expect(validateBookForm({ ...validForm(), isbn: '84-376-0494-X' })).toEqual({});
  });
});

describe('bookFormToInput', () => {
  it('al crear convierte el precio y omite los opcionales vacíos', () => {
    expect(bookFormToInput(validForm())).toEqual({
      title: 'Rayuela',
      author_ids: ['a1'],
      genre_id: 'g1',
      isbn: '978-84-376-0457-2',
      price_cents: 32900,
    });
  });

  it('al crear incluye los opcionales informados', () => {
    const input = bookFormToInput({
      ...validForm(),
      publisher: { id: 'p1', name: 'Cátedra' },
      publication_year: '1963',
      description: ' Novela ',
    });
    expect(input).toMatchObject({
      publisher_id: 'p1',
      publication_year: 1963,
      description: 'Novela',
    });
  });

  it('al editar los vacíos quitan la editorial, el año y la descripción', () => {
    expect(bookFormToInput(validForm(), { isEdit: true })).toMatchObject({
      publisher_id: null,
      publication_year: null,
      description: '',
    });
  });

  it('bookToForm y bookFormToInput conservan los datos del libro', () => {
    const form = bookToForm(bookDetail());
    expect(form.price).toBe('399.00');
    expect(form.publication_year).toBe('1967');
    expect(bookFormToInput(form, { isEdit: true })).toMatchObject({
      price_cents: 39900,
      publisher_id: 'p1',
      publication_year: 1967,
      genre_id: 'g1',
    });
    expect(bookToForm(bookDetail({ publication_year: null, description: null }))).toMatchObject({
      publication_year: '',
      description: '',
    });
  });
});

describe('apiFieldErrors', () => {
  it('reparte los details de un 400 por campo', () => {
    const error = new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Datos no válidos',
      details: [
        { field: 'author_ids.0', message: 'Identificador no válido' },
        { field: 'isbn', message: 'ISBN no válido' },
      ],
    });
    expect(apiFieldErrors(error)).toEqual({
      author_ids: 'Identificador no válido',
      isbn: 'ISBN no válido',
    });
  });

  it('lleva el ISBN duplicado a su campo', () => {
    const error = new ApiError({
      status: 409,
      code: 'ISBN_TAKEN',
      message: 'Ya existe un libro con ese ISBN',
    });
    expect(apiFieldErrors(error)).toEqual({ isbn: 'Ya existe un libro con ese ISBN' });
  });
});
