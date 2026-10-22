// Datos de prueba con la forma del contrato de V2 (BookSummary, BookDetail y Offer)
export const NOVELA = { id: 'g1', name: 'Novela', slug: 'novela' };
export const ENSAYO = { id: 'g2', name: 'Ensayo', slug: 'ensayo' };

export const bookSummary = (overrides = {}) => ({
  id: 'b1',
  title: 'Cien años de soledad',
  authors: [{ id: 'a1', name: 'Gabriel García Márquez' }],
  isbn: '9780307474728',
  genre: NOVELA,
  cover_url: null,
  price_cents: 39900,
  min_price_cents: 37900,
  available_offers: 1,
  is_available: true,
  rating_avg: null,
  rating_users: 0,
  favorites_count: 0,
  ...overrides,
});

export const page = (items, overrides = {}) => ({
  items,
  page: 1,
  limit: 20,
  total: items.length,
  total_pages: items.length ? 1 : 0,
  ...overrides,
});

export const offer = (overrides = {}) => ({
  store_id: 's1',
  store_name: 'Librería Demo Centro',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00; S 10:00–14:00',
  phone: null,
  price_cents: 39900,
  available: 5,
  is_sold_out: false,
  local_description: null,
  edition_notes: null,
  item_condition: 'new',
  can_reserve: true,
  ...overrides,
});

export const bookDetail = (overrides = {}) => ({
  ...bookSummary(),
  description: 'La historia de la familia Buendía.',
  publisher: { id: 'p1', name: 'Vintage Español' },
  publication_year: 1967,
  reviews_count: 0,
  offers: [offer()],
  ...overrides,
});
