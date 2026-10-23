// Datos de prueba de M4 con la forma del contrato (Reservation y notificaciones)
export const reservation = (overrides = {}) => ({
  id: 'r1',
  book: { id: 'b1', title: 'Cien años de soledad' },
  store: {
    id: 's1',
    name: 'Librería Demo Centro',
    address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  },
  price_cents: 39900,
  status: 'pending',
  created_at: '2026-10-22T18:00:00Z',
  accepted_at: null,
  pickup_deadline: null,
  expires_at: '2026-10-29T18:00:00Z',
  closed_at: null,
  close_reason: null,
  close_note: null,
  ...overrides,
});

export const acceptedReservation = (overrides = {}) =>
  reservation({
    id: 'r2',
    book: { id: 'b2', title: 'Pedro Páramo' },
    status: 'accepted',
    accepted_at: '2026-10-22T19:00:00Z',
    pickup_deadline: '2026-10-25T19:00:00Z',
    expires_at: '2026-10-25T19:00:00Z',
    ...overrides,
  });

export const notification = (overrides = {}) => ({
  id: 'n1',
  type: 'reservation_accepted',
  message: 'Librería Demo Centro aceptó tu reserva de «Aura». Tienes 3 días para recogerla.',
  link: '/me/reservations',
  read_at: null,
  created_at: '2026-10-22T19:00:00Z',
  ...overrides,
});
