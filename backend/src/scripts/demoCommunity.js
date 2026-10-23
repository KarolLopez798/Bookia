// Favoritos y reseñas de DEMOSTRACIÓN de M5 (T086). Solo se crean si existen las cuentas demo de
// lector (T054) con su rol esperado, y son idempotentes: cada favorito o reseña se busca antes de
// crearlo. Los resúmenes de Book se ajustan con los mismos servicios que usa la API.
import { Review, User } from '../models/index.js';
import { addFavorite } from '../services/favoriteService.js';
import { recomputeBookRating } from '../services/ratingService.js';
import { DEMO_ACCOUNTS, findDemoAccount, wrongRoleNote } from './demoAccounts.js';

const CIEN_ANOS = '9780307474728';
const PEDRO_PARAMO = '9788437604183';
const COMO_AGUA = '9780385721233';
const AURA = '9789684113466';

// [cuenta demo, clave del libro (ISBN)]
export const DEMO_FAVORITES = [
  ['reader', CIEN_ANOS],
  ['reader', PEDRO_PARAMO],
  ['reader', AURA],
  ['applicant', CIEN_ANOS],
  ['applicant', COMO_AGUA],
];

// [cuenta demo, libro, calificación, comentario]. La lectora tiene dos reseñas de «Cien años de
// soledad»: la primera queda como historial y para el promedio cuenta la segunda (FR-042)
export const DEMO_REVIEWS = [
  ['reader', CIEN_ANOS, 3, 'Me costó entrar en Macondo y en tantos Aurelianos.'],
  ['reader', CIEN_ANOS, 5, 'Al releerlo me atrapó de principio a fin. Imprescindible.'],
  ['reader', PEDRO_PARAMO, 4, 'Breve e inquietante: hay que leerlo con calma.'],
  ['applicant', CIEN_ANOS, 4, 'Una saga familiar inolvidable, con un final redondo.'],
  ['applicant', AURA, 5, 'Se lee de una sentada y deja con ganas de releerlo.'],
];

/** `books`: mapa clave del libro (ISBN o título) → documento, el que crea seedDemo. */
export async function seedDemoCommunity(books, counter) {
  const accounts = {};
  const notes = [];
  for (const [key, account] of Object.entries(DEMO_ACCOUNTS)) {
    if (account.role !== 'user') continue;
    accounts[key] = await findDemoAccount(account);
    if (!accounts[key] && (await User.exists({ email: account.email }))) {
      notes.push(wrongRoleNote(account));
    }
  }
  if (!Object.values(accounts).some(Boolean)) {
    return [
      'Sin cuentas de lector de demostración: no se crean favoritos ni reseñas',
      ...notes,
    ].join('. ');
  }

  for (const [key, bookKey] of DEMO_FAVORITES) {
    const user = accounts[key];
    if (!user) continue;
    if (await addFavorite(user._id, books.get(bookKey)._id)) counter.created += 1;
  }

  const reviewed = new Set();
  for (const [key, bookKey, rating, comment] of DEMO_REVIEWS) {
    const user = accounts[key];
    if (!user) continue;
    const book = books.get(bookKey);
    reviewed.add(book._id);
    if (await Review.exists({ user_id: user._id, book_id: book._id, comment })) continue;
    await Review.create({
      user_id: user._id,
      book_id: book._id,
      author_name: user.name,
      rating,
      comment,
    });
    counter.created += 1;
  }
  // Promedios derivados: se recalculan siempre y no cuentan como registros nuevos
  for (const bookId of reviewed) await recomputeBookRating(bookId);
  return ['Favoritos y reseñas de demostración listos', ...notes].join('. ');
}
