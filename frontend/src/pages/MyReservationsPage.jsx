// Reservas del lector (/me/reservations; FR-031 y FR-033, US4): filtro por estado y cancelación
// de las pendientes y aceptadas, con confirmación
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ReservationCard } from '../components/ReservationCard.jsx';
import { ReservationFilters } from '../components/ReservationFilters.jsx';
import { Toast } from '../components/Toast.jsx';
import { useCurrency } from '../hooks/useCurrency.js';
import { useReservations } from '../hooks/useReservations.js';
import { useToast } from '../hooks/useToast.js';
import { cancelMyReservation, listMyReservations } from '../services/reservationsService.js';
import { isActiveReservation } from '../utils/reservationStatusLabel.js';

const CATALOG_LINK =
  'inline-flex min-h-11.5 items-center rounded-full bg-accent px-5.5 font-bold text-white no-underline hover:bg-accent-dark hover:text-white';

export function MyReservationsPage() {
  const { status, setStatus, page, data, loading, error, setPage, reload } =
    useReservations(listMyReservations);
  const currency = useCurrency();
  const toast = useToast();
  const [cancelling, setCancelling] = useState(null);

  async function confirmCancel() {
    setCancelling((current) => ({ ...current, busy: true, error: null }));
    try {
      await cancelMyReservation(cancelling.reservation.id);
      setCancelling(null);
      toast.show('Reserva cancelada');
      reload();
    } catch (cancelError) {
      setCancelling((current) => ({ ...current, busy: false, error: cancelError }));
    }
  }

  const target = cancelling?.reservation;
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Mis reservas</h1>
      <ReservationFilters status={status} onChange={setStatus} />

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className="font-bold underline">
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : loading && !data ? (
        <p role="status" className="text-muted">
          Cargando tus reservas…
        </p>
      ) : data.items.length === 0 ? (
        status ? (
          <EmptyState title="No tienes reservas en este estado" />
        ) : (
          <EmptyState
            title="Todavía no tienes reservas"
            description="Busca un libro y pide a una librería que te guarde un ejemplar."
            action={
              <Link to="/books" className={CATALOG_LINK}>
                Explorar el catálogo
              </Link>
            }
          />
        )
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.items.map((reservation) => (
              <ReservationCard key={reservation.id} reservation={reservation} currency={currency}>
                {isActiveReservation(reservation.status) && (
                  <button
                    type="button"
                    onClick={() => setCancelling({ reservation, busy: false, error: null })}
                    aria-label={`Cancelar la reserva de «${reservation.book.title}»`}
                    className="min-h-10.5 rounded-full px-3.5 font-bold text-danger hover:bg-danger-bg"
                  >
                    Cancelar reserva
                  </button>
                )}
              </ReservationCard>
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(cancelling)}
        title={target ? `¿Cancelar la reserva de «${target.book.title}»?` : ''}
        confirmLabel="Sí, cancelar la reserva"
        busyLabel="Cancelando…"
        onConfirm={confirmCancel}
        onCancel={() => setCancelling(null)}
        busy={cancelling?.busy}
        error={cancelling?.error}
      >
        <p>
          {target?.status === 'accepted'
            ? `${target.store.name} volverá a tener disponible el ejemplar que te guardaba.`
            : 'La librería dejará de ver tu solicitud.'}{' '}
          No se puede deshacer.
        </p>
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
