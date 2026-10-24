// Textos de los rankings: favoritos (FR-040) y promedio con los lectores que cuentan (FR-046)

export const favoritesStat = (book) =>
  book.favorites_count === 1 ? '1 favorito' : `${book.favorites_count} favoritos`;

/** «4.8 de 5 · 5 lectores»: el promedio con un decimal (research V2-R12). */
export function ratingStat(book) {
  if (!book.rating_users) return 'Sin calificaciones';
  const users = book.rating_users === 1 ? '1 lector' : `${book.rating_users} lectores`;
  return `${book.rating_avg.toFixed(1)} de 5 · ${users}`;
}
