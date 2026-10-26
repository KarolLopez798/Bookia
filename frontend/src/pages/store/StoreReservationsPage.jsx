// Reservas de la librería (/store/reservations; FR-028 a FR-031, FR-033 y FR-037): aceptar,
// rechazar con una nota opcional, cancelar con motivo obligatorio y confirmar la recogida.
// Suspendida, solo puede confirmar recogidas (D7); la API lo impone igualmente
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { ReservationCard } from '../../components/ReservationCard.jsx';
import { ReservationFilters } from '../../components/ReservationFilters.jsx';
import { StoreSuspendedNotice } from '../../components/StoreSuspendedNotice.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useCurrency } from '../../hooks/useCurrency.js';
import { useMyStore } from '../../hooks/useMyStore.js';
import { useReservations } from '../../hooks/useReservations.js';
import { useToast } from '../../hooks/useToast.js';
import {
  acceptReservation,
  cancelStoreReservation,
  listStoreReservations,
  pickupReservation,
  rejectReservation,
} from '../../services/reservationsService.js';

const days = (count) => `${count} ${count === 1 ? 'día' : 'días'}`;

// Cada acción: textos del diálogo, nota (opcional u obligatoria), llamada y aviso final
const ACTIONS = {
  accept: {
    title: (title) => `¿Aceptar la reserva de «${title}»?`,
    confirm: 'Aceptar reserva',
    tone: 'primary',
    body: (store) =>
      `Se apartará un ejemplar y el lector tendrá ${days(store?.pickup_window_days ?? 3)} para recogerlo.`,
    run: (reservation) => acceptReservation(reservation.id),
    done: 'Reserva aceptada',
  },
  reject: {
    title: (title) => `¿Rechazar la reserva de «${title}»?`,
    confirm: 'Rechazar reserva',
    tone: 'danger',
    note: { label: 'Nota para el lector (opcional)', required: false },
    run: (reservation, note) => rejectReservation(reservation.id, note),
    done: 'Reserva rechazada',
  },
  cancel: {
    title: (title) => `¿Cancelar la reserva de «${title}»?`,
    confirm: 'Cancelar reserva',
    tone: 'danger',
    body: () => 'El ejemplar apartado volverá a estar disponible y el lector verá el motivo.',
    note: { label: 'Motivo de la cancelación *', required: true },
    run: (reservation, note) => cancelStoreReservation(reservation.id, note),
    done: 'Reserva cancelada',
  },
  pickup: {
    title: (title) => `¿Confirmar la recogida de «${title}»?`,
    confirm: 'Confirmar recogida',
    tone: 'primary',
    body: () => 'El stock bajará en una unidad de forma definitiva.',
    run: (reservation) => pickupReservation(reservation.id),
    done: 'Recogida confirmada',
  },
};

const BUTTON = 'min-h-10.5 rounded-full px-4 font-bold';
const PRIMARY = `${BUTTON} bg-accent text-white hover:bg-accent-dark`;
const DANGER = `${BUTTON} text-danger hover:bg-danger-bg`;

function Actions({ reservation, suspended, onAction }) {
  const open = (action) => () => onAction(action, reservation);
  // Nombre accesible con contexto: cada tarjeta tiene los mismos botones (H2)
  const of = `la reserva de ${reservation.reader?.name ?? 'un lector'} de «${reservation.book?.title}»`;
  if (reservation.status === 'pending' && !suspended) {
    return (
      <>
        <button
          type="button"
          onClick={open('accept')}
          aria-label={`Aceptar ${of}`}
          className={PRIMARY}
        >
          Aceptar
        </button>
        <button
          type="button"
          onClick={open('reject')}
          aria-label={`Rechazar ${of}`}
          className={DANGER}
        >
          Rechazar
        </button>
      </>
    );
  }
  if (reservation.status !== 'accepted') return null;
  return (
    <>
      <button
        type="button"
        onClick={open('pickup')}
        aria-label={`Confirmar la recogida de ${of}`}
        className={PRIMARY}
      >
        Confirmar recogida
      </button>
      {!suspended && (
        <button
          type="button"
          onClick={open('cancel')}
          aria-label={`Cancelar ${of}`}
          className={DANGER}
        >
          Cancelar
        </button>
      )}
    </>
  );
}

export function StoreReservationsPage() {
  const { store, suspended } = useMyStore();
  const { status, setStatus, page, data, loading, error, setPage, reload } = useReservations(
    listStoreReservations,
    { defaultStatus: 'pending' },
  );
  const currency = useCurrency();
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const action = dialog && ACTIONS[dialog.action];

  async function confirm() {
    const note = dialog.note.trim();
    if (action.note?.required && !note) {
      setDialog({ ...dialog, noteError: 'Indica el motivo de la cancelación' });
      return;
    }
    setDialog({ ...dialog, busy: true, error: null, noteError: null });
    try {
      await action.run(dialog.reservation, note || undefined);
      setDialog(null);
      toast.show(action.done);
      reload();
    } catch (actionError) {
      setDialog((current) => ({ ...current, busy: false, error: actionError }));
    }
  }

  const openDialog = (name, reservation) =>
    setDialog({ action: name, reservation, note: '', busy: false, error: null, noteError: null });

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Reservas</h1>
      {suspended && (
        <div className="flex flex-col gap-2">
          <StoreSuspendedNotice reason={store.suspension_reason} />
          <p className="text-[15px]">
            Solo puedes confirmar las recogidas de las reservas aceptadas; las pendientes se
            rechazaron al suspender la librería.
          </p>
        </div>
      )}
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
          Cargando las reservas…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No hay reservas en este estado"
          description="Las solicitudes nuevas de los lectores aparecerán como pendientes."
        />
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.items.map((reservation) => (
              <ReservationCard
                key={reservation.id}
                reservation={reservation}
                currency={currency}
                showReader
              >
                <Actions reservation={reservation} suspended={suspended} onAction={openDialog} />
              </ReservationCard>
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(dialog)}
        title={dialog ? action.title(dialog.reservation.book.title) : ''}
        confirmLabel={action?.confirm ?? ''}
        busyLabel="Guardando…"
        tone={action?.tone}
        onConfirm={confirm}
        onCancel={() => setDialog(null)}
        busy={dialog?.busy}
        error={dialog?.error}
      >
        {action?.body && <p>{action.body(store)}</p>}
        {action?.note && (
          <FormField
            label={action.note.label}
            multiline
            rows={3}
            maxLength={500}
            value={dialog.note}
            onChange={(event) => setDialog({ ...dialog, note: event.target.value })}
            error={dialog.noteError}
            className={action.body ? 'mt-3' : ''}
          />
        )}
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
