// Catálogo de DEMOSTRACIÓN ampliado: al menos 15 libros por género junto con demoData.js.
// Títulos, autores y años son reales; el ISBN, el precio y el inventario son de ejemplo:
// - ISBN-13 válidos con el prefijo 979-0, reservado a las partituras (ISMN), así que ningún
//   libro real los usa y no se confunden con ediciones existentes.
// - Precios de referencia de ejemplo en centavos de MXN.
// - Inventario repartido de forma determinista entre las 4 tiendas demo (con algún agotado).
import { CLASSICS_CATALOG } from './demoCatalogClassics.js';
import { NARRATIVE_CATALOG } from './demoCatalogNarrative.js';
import { NONFICTION_CATALOG } from './demoCatalogNonfiction.js';
import { POPULAR_CATALOG } from './demoCatalogPopular.js';
import { DEMO_STORES } from './demoData.js';

const CATALOG_BY_GENRE = {
  ...NARRATIVE_CATALOG,
  ...CLASSICS_CATALOG,
  ...POPULAR_CATALOG,
  ...NONFICTION_CATALOG,
};

const PRICES = [14900, 17900, 19900, 22900, 24900, 27900, 29900, 32900, 34900, 39900];
const STOCKS = [3, 5, 2, 0, 4, 1, 6, 2];
const STORE_NAMES = DEMO_STORES.map((store) => store.name);

/** Añade el dígito de control ISBN-13 a 12 dígitos. */
export function withIsbn13Check(twelveDigits) {
  const sum = [...twelveDigits].reduce((acc, digit, i) => acc + Number(digit) * (i % 2 ? 3 : 1), 0);
  return `${twelveDigits}${(10 - (sum % 10)) % 10}`;
}

const pad = (value, length) => String(value).padStart(length, '0');

function buildBooks() {
  return Object.entries(CATALOG_BY_GENRE).flatMap(([genre, entries], genreIndex) =>
    entries.map(([title, authors, year], index) => {
      const book = {
        title,
        authors: Array.isArray(authors) ? authors : [authors],
        genre,
        isbn: withIsbn13Check(`9790${pad(genreIndex + 1, 2)}${pad(index + 1, 6)}`),
        price_cents: PRICES[(genreIndex * 7 + index) % PRICES.length],
      };
      if (year !== null) book.publication_year = year;
      return book;
    }),
  );
}

export const CATALOG_BOOKS = buildBooks();

export const CATALOG_AUTHORS = [...new Set(CATALOG_BOOKS.flatMap((book) => book.authors))];

/** [tienda, ISBN, stock, precio propio o null], con el mismo formato que DEMO_INVENTORY. */
export const CATALOG_INVENTORY = CATALOG_BOOKS.flatMap((book, k) => {
  const ownPrice = k % 5 === 0 ? book.price_cents - 2000 : null;
  const rows = [
    [STORE_NAMES[k % STORE_NAMES.length], book.isbn, STOCKS[k % STOCKS.length], ownPrice],
  ];
  if (k % 3 === 0) {
    rows.push([STORE_NAMES[(k + 2) % STORE_NAMES.length], book.isbn, (k % 4) + 1, null]);
  }
  return rows;
});
