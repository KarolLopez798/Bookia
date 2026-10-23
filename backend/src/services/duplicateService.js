// Detección de posibles duplicados antes de dar de alta un libro (FR-016, research V2-R5).
// Nunca fusiona: solo devuelve candidatos para que la persona decida.
import mongoose from 'mongoose';
import { Book, MAX_AUTHORS } from '../models/Book.js';
import { containsRegExp } from '../utils/escapeRegExp.js';
import { normalizeIsbn } from '../utils/isbn.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';

export const MAX_CANDIDATES = 10;

/** ¿Comparte el libro algún autor (por nombre normalizado) con los indicados? */
function sharesAuthor(book, authorTerms) {
  const names = (book.author_search ?? '').split(' | ');
  return authorTerms.some((term) => names.includes(term));
}

/**
 * Devuelve hasta MAX_CANDIDATES coincidencias ordenadas por fuerza:
 * - `isbn`: mismo ISBN normalizado.
 * - `exact`: mismo título normalizado y algún autor en común.
 * - `similar`: un título contiene al otro y comparten autor, o mismo título con otros autores.
 */
export async function findDuplicates({ isbn, title, authorNames = [], excludeId } = {}) {
  const exclude = excludeId ? { _id: mongoose.trusted({ $ne: excludeId }) } : {};
  const candidates = [];
  const seen = new Set();
  const add = (book, match) => {
    if (seen.has(String(book._id)) || candidates.length >= MAX_CANDIDATES) return;
    seen.add(String(book._id));
    candidates.push({ match, book });
  };

  const normalizedIsbn = isbn ? normalizeIsbn(isbn) : '';
  if (normalizedIsbn) {
    const byIsbn = await Book.findOne({ isbn: normalizedIsbn, ...exclude }).lean();
    if (byIsbn) add(byIsbn, 'isbn');
  }

  const titleTerm = normalizeSearch(title);
  if (titleTerm) {
    // Sin repetidos ni más de MAX_AUTHORS nombres, aunque el llamante no los haya filtrado
    const authorTerms = [...new Set(authorNames.map(normalizeSearch).filter(Boolean))].slice(
      0,
      MAX_AUTHORS,
    );
    const sameTitle = await Book.find({ title_search: titleTerm, ...exclude })
      .limit(MAX_CANDIDATES)
      .lean();
    for (const book of sameTitle) {
      add(book, authorTerms.length === 0 || sharesAuthor(book, authorTerms) ? 'exact' : 'similar');
    }
    // Títulos que contienen el término (por ejemplo, «Cien años» frente a «Cien años de soledad»)
    const containing = await Book.find({ title_search: containsRegExp(titleTerm), ...exclude })
      .limit(MAX_CANDIDATES * 2)
      .lean();
    for (const book of containing) {
      if (authorTerms.length === 0 || sharesAuthor(book, authorTerms)) add(book, 'similar');
    }
    // Y al revés: libros de los mismos autores cuyo título está contenido en el nuevo. Una sola
    // consulta para todos los autores, no una por nombre
    if (authorTerms.length > 0) {
      const byAuthor = await Book.find({
        $or: authorTerms.map((term) => ({ author_search: containsRegExp(term) })),
        ...exclude,
      })
        .limit(50)
        .lean();
      for (const book of byAuthor) {
        if (titleTerm.includes(book.title_search) && sharesAuthor(book, authorTerms)) {
          add(book, 'similar');
        }
      }
    }
  }

  const order = { isbn: 0, exact: 1, similar: 2 };
  return candidates.sort((a, b) => order[a.match] - order[b.match]);
}
