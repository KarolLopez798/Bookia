// Referencias de un libro (autores, género y editorial): existencia y búsqueda desnormalizada
import mongoose from 'mongoose';
import { Author } from '../models/Author.js';
import { Book } from '../models/Book.js';
import { Genre } from '../models/Genre.js';
import { Publisher } from '../models/Publisher.js';
import { HttpError } from '../utils/httpError.js';

/** Une los nombres normalizados de los autores respetando el orden de author_ids. */
export function buildAuthorSearch(authorIds, authors) {
  const namesById = new Map(authors.map((author) => [String(author._id), author.name_search]));
  return authorIds
    .map((id) => namesById.get(String(id)))
    .filter(Boolean)
    .join(' | ');
}

/**
 * Comprueba que existen las referencias indicadas (FR-013a) y devuelve el author_search
 * calculado cuando se pasan author_ids. Lanza 400 con el detalle de cada campo inválido.
 */
export async function resolveBookRefs({ author_ids, genre_id, publisher_id }, session) {
  const details = [];
  let authorSearch;

  if (author_ids) {
    const authors = await Author.find(
      { _id: mongoose.trusted({ $in: author_ids }) },
      { name_search: 1 },
    )
      .session(session)
      .lean();
    if (authors.length !== author_ids.length) {
      details.push({ field: 'author_ids', message: 'Algún autor no existe' });
    }
    authorSearch = buildAuthorSearch(author_ids, authors);
  }
  if (genre_id && !(await Genre.exists({ _id: genre_id }).session(session))) {
    details.push({ field: 'genre_id', message: 'El género no existe' });
  }
  if (publisher_id && !(await Publisher.exists({ _id: publisher_id }).session(session))) {
    details.push({ field: 'publisher_id', message: 'La editorial no existe' });
  }
  if (details.length > 0) throw new HttpError(400, 'VALIDATION_ERROR', 'Datos no válidos', details);
  return { authorSearch };
}

/** Recalcula author_search de los libros de un autor tras renombrarlo (FR-013c). */
export async function refreshAuthorSearch(authorId, session) {
  const books = await Book.find({ author_ids: authorId }, { author_ids: 1 })
    .session(session)
    .lean();
  if (books.length === 0) return 0;
  const authorIds = [...new Set(books.flatMap((book) => book.author_ids.map(String)))];
  const authors = await Author.find(
    { _id: mongoose.trusted({ $in: authorIds }) },
    { name_search: 1 },
  )
    .session(session)
    .lean();
  await Book.bulkWrite(
    books.map((book) => ({
      updateOne: {
        filter: { _id: book._id },
        update: { $set: { author_search: buildAuthorSearch(book.author_ids, authors) } },
      },
    })),
    { session },
  );
  return books.length;
}
