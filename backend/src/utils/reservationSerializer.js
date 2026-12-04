// Forma de respuesta de las reservas (contracts/rest-api.md § Reservas)
const idOf = (value) => String(value?._id ?? value);

/** Reservation del contrato; con withReader añade el nombre del lector (sin correo). */
export function toPublic(reservation, { withReader = false } = {}) {
  const json = {
    id: String(reservation._id),
    book: { id: idOf(reservation.book_id), title: reservation.book_title },
    store: {
      id: idOf(reservation.store_id),
      name: reservation.store_name,
      address: reservation.store_address,
    },
    price_cents: reservation.price_cents,
    status: reservation.status,
    created_at: reservation.created_at,
    accepted_at: reservation.accepted_at ?? null,
    pickup_deadline: reservation.pickup_deadline ?? null,
    expires_at: reservation.expires_at ?? null,
    closed_at: reservation.closed_at ?? null,
    close_reason: reservation.close_reason ?? null,
    close_note: reservation.close_note ?? null,
  };
  if (withReader) json.reader = { name: reservation.user_id?.name ?? null };
  return json;
}
