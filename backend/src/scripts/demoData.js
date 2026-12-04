// Datos de DEMOSTRACIÓN para desarrollo. Los establecimientos son ficticios (no representan
// negocios reales de Huauchinango) y los datos editoriales de los libros son ilustrativos.
// Precios en centavos de peso mexicano (MXN).

export const DEMO_AUTHORS = [
  'Gabriel García Márquez',
  'Juan Rulfo',
  'Octavio Paz',
  'Laura Esquivel',
  'Isabel Allende',
  'Jorge Luis Borges',
  'Carlos Fuentes',
  'Antoine de Saint-Exupéry',
  'Miguel de Cervantes',
  'Julio Cortázar',
  'Terry Pratchett',
  'Neil Gaiman',
];

export const DEMO_PUBLISHERS = [
  'Vintage Español',
  'Cátedra',
  'Fondo de Cultura Económica',
  'Anchor Books',
  'Debolsillo',
  'Era',
  'Salamandra',
  'Alfaguara',
  'Timun Mas',
];

export const DEMO_BOOKS = [
  {
    title: 'Cien años de soledad',
    authors: ['Gabriel García Márquez'],
    genre: 'novela',
    publisher: 'Vintage Español',
    isbn: '9780307474728',
    price_cents: 39900,
    publication_year: 1967,
    description: 'La historia de la familia Buendía a lo largo de siete generaciones en Macondo.',
  },
  {
    title: 'Crónica de una muerte anunciada',
    authors: ['Gabriel García Márquez'],
    genre: 'novela',
    publisher: 'Vintage Español',
    isbn: '9780307475961',
    price_cents: 24900,
    publication_year: 1981,
  },
  {
    title: 'Pedro Páramo',
    authors: ['Juan Rulfo'],
    genre: 'novela',
    publisher: 'Cátedra',
    isbn: '9788437604183',
    price_cents: 21900,
    publication_year: 1955,
  },
  {
    title: 'El laberinto de la soledad',
    authors: ['Octavio Paz'],
    genre: 'ensayo',
    publisher: 'Fondo de Cultura Económica',
    isbn: '9789681603014',
    price_cents: 18900,
    publication_year: 1950,
  },
  {
    title: 'Como agua para chocolate',
    authors: ['Laura Esquivel'],
    genre: 'romantica',
    publisher: 'Anchor Books',
    isbn: '9780385721233',
    price_cents: 27900,
    publication_year: 1989,
  },
  {
    title: 'La casa de los espíritus',
    authors: ['Isabel Allende'],
    genre: 'novela',
    publisher: 'Debolsillo',
    isbn: '9780525433477',
    price_cents: 29900,
    publication_year: 1982,
  },
  {
    title: 'Ficciones',
    authors: ['Jorge Luis Borges'],
    genre: 'fantasia',
    publisher: 'Debolsillo',
    isbn: '9788466356848',
    price_cents: 25900,
    publication_year: 1944,
  },
  {
    title: 'Aura',
    authors: ['Carlos Fuentes'],
    genre: 'novela',
    publisher: 'Era',
    isbn: '9789684113466',
    price_cents: 14900,
    publication_year: 1962,
  },
  {
    title: 'El principito',
    authors: ['Antoine de Saint-Exupéry'],
    genre: 'infantil',
    publisher: 'Salamandra',
    isbn: '9788498381498',
    price_cents: 19900,
    publication_year: 1943,
  },
  {
    title: 'Don Quijote de la Mancha',
    authors: ['Miguel de Cervantes'],
    genre: 'novela',
    publisher: 'Alfaguara',
    isbn: '9788420412146',
    price_cents: 49900,
    publication_year: 1605,
  },
  {
    title: 'Rayuela',
    authors: ['Julio Cortázar'],
    genre: 'novela',
    publisher: 'Cátedra',
    isbn: '9788437604572',
    price_cents: 32900,
    publication_year: 1963,
  },
  {
    // Ejemplo de libro con varios autores
    title: 'Buenos presagios',
    authors: ['Terry Pratchett', 'Neil Gaiman'],
    genre: 'fantasia',
    publisher: 'Timun Mas',
    isbn: '9788445076736',
    price_cents: 34900,
    publication_year: 1990,
  },
];

// Librerías REALES, con sus datos públicos confirmados por el equipo el 2026-12-04. Su inventario y
// sus precios (DEMO_INVENTORY y demoCatalog.js) son de ejemplo: el pie de la aplicación lo avisa.
export const DEMO_STORES = [
  {
    name: 'Librería Diamante',
    address: 'Miguel Hidalgo 6, Centro, 73160 Huauchinango, Pue.',
    opening_hours: 'L–S 9:00–18:00',
    phone: '776 762 4792',
  },
  {
    name: 'Librería Cristiana El Shaddai',
    address: 'Nigromante 12, Centro, 73170 Huauchinango, Pue.',
    opening_hours: 'L–D 9:00–20:30',
    phone: '776 745 6647',
  },
  {
    name: 'Librería Guadalupana',
    address: 'Santos Degollado 51, Centro, 73170 Huauchinango, Pue.',
    opening_hours: 'L–D 11:00–20:00',
    phone: '776 762 2334',
  },
  {
    name: 'Librería Silfer',
    address: 'Profesora Ofelia Galindo 110, Centro, 73080 Xicotepec de Juárez, Pue.',
    opening_hours: 'L–D 9:00–20:30',
    phone: '764 764 4855',
  },
];

// Bookia V2: libros sin ISBN (FR-015), FICTICIOS como su autor. Se identifican por título y autor.
export const DEMO_LOCAL_AUTHOR = 'Autoría Local (demostración)';
export const DEMO_BOOKS_WITHOUT_ISBN = [
  {
    title: 'Cuentos de la sierra (edición de demostración)',
    authors: [DEMO_LOCAL_AUTHOR],
    genre: 'novela',
    price_cents: 15900,
    description: 'Libro ficticio de demostración, editado sin ISBN.',
  },
  {
    title: 'Cuadernillo de poemas (edición de demostración)',
    authors: [DEMO_LOCAL_AUTHOR],
    genre: 'poesia',
    description: 'Libro ficticio de demostración, sin ISBN ni precio de referencia.',
  },
];

// Portadas de ejemplo (https) para algunos libros de demostración, por ISBN. Las sirve Open
// Library: al mostrarlas, el navegador del visitante se conecta a ese servicio externo.
export const DEMO_COVERS = {
  9780307474728: 'https://covers.openlibrary.org/b/isbn/9780307474728-M.jpg',
  9788437604183: 'https://covers.openlibrary.org/b/isbn/9788437604183-M.jpg',
  9780385721233: 'https://covers.openlibrary.org/b/isbn/9780385721233-M.jpg',
};

// Inventario: [tienda, ISBN o título, stock, precio propio en centavos o null]. Sin precio propio,
// seedDemo usa el precio de referencia del libro. "Ficciones" y "Buenos presagios" quedan sin
// tienda a propósito, y hay un libro agotado (stock 0).
export const DEMO_INVENTORY = [
  ['Librería Diamante', '9780307474728', 5, null],
  ['Librería Diamante', '9788437604183', 3, 19900],
  ['Librería Diamante', '9789681603014', 2, null],
  ['Librería Diamante', '9788420412146', 1, null],
  ['Librería Cristiana El Shaddai', '9780307474728', 2, 37900],
  ['Librería Cristiana El Shaddai', '9780385721233', 4, null],
  ['Librería Cristiana El Shaddai', '9788498381498', 6, 17900],
  ['Librería Guadalupana', '9780307475961', 3, null],
  ['Librería Guadalupana', '9780525433477', 0, null],
  ['Librería Guadalupana', '9789684113466', 2, null],
  ['Librería Silfer', '9788437604572', 1, 29900],
  ['Librería Silfer', '9788498381498', 2, null],
  ['Librería Cristiana El Shaddai', 'Cuentos de la sierra (edición de demostración)', 3, null],
  ['Librería Silfer', 'Cuadernillo de poemas (edición de demostración)', 1, 5000],
];
