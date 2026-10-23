// Suspender o activar una librería desde la administración (FR-036 a FR-038, D7). Al suspender
// pide el motivo y muestra cuántas reservas pendientes se rechazarán
import { useEffect, useState } from 'react';
import { activateStore, getStoreDeletionImpact, suspendStore } from '../services/storesService.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { FormField } from './FormField.jsx';

function pendingText(count) {
  if (count === 0) return 'No tiene reservas pendientes.';
  const reservations = count === 1 ? '1 reserva pendiente' : `${count} reservas pendientes`;
  return `Se rechazará${count === 1 ? '' : 'n'} ${reservations} y se avisará a ${
    count === 1 ? 'su lector' : 'los lectores'
  }.`;
}

/** `store` abre el diálogo: suspender si está activa, activar si está suspendida. */
export function StoreStatusDialog({ store, onClose, onDone }) {
  const [impact, setImpact] = useState(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const suspending = store?.status === 'active';

  useEffect(() => {
    if (!store) return undefined;
    let active = true;
    setImpact(null);
    setReason('');
    setReasonError(null);
    setError(null);
    if (store.status === 'active') {
      getStoreDeletionImpact(store.id)
        .then((result) => active && setImpact(result))
        .catch((loadError) => active && setError(loadError));
    }
    return () => {
      active = false;
    };
  }, [store]);

  async function confirm() {
    if (suspending && !reason.trim()) {
      setReasonError('Indica el motivo de la suspensión');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (suspending) await suspendStore(store.id, reason.trim());
      else await activateStore(store.id);
      onDone(suspending ? 'Librería suspendida' : 'Librería activada');
    } catch (actionError) {
      setError(actionError);
    } finally {
      setBusy(false);
    }
  }

  const name = store?.name ?? '';
  return (
    <ConfirmDialog
      open={Boolean(store)}
      title={suspending ? `¿Suspender «${name}»?` : `¿Activar «${name}»?`}
      confirmLabel={suspending ? 'Suspender librería' : 'Activar librería'}
      busyLabel={suspending ? 'Suspendiendo…' : 'Activando…'}
      tone={suspending ? 'danger' : 'primary'}
      onConfirm={confirm}
      onCancel={onClose}
      busy={busy}
      confirmDisabled={suspending && !impact}
      error={error}
    >
      {suspending ? (
        <div className="flex flex-col gap-3">
          {impact ? (
            <p>
              <strong>{pendingText(impact.pending_reservations ?? 0)}</strong> Las reservas
              aceptadas siguen vigentes y la librería solo podrá confirmar su recogida; no podrá
              modificar su inventario ni aceptar reservas nuevas.
            </p>
          ) : (
            !error && <p className="text-muted">Comprobando sus reservas…</p>
          )}
          <FormField
            label="Motivo de la suspensión *"
            hint="La librería lo verá en su panel."
            multiline
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            error={reasonError}
          />
        </div>
      ) : (
        <p>
          La librería recuperará la gestión de su inventario y de sus reservas, y volverá a aparecer
          en las fichas de los libros. Su historial no cambia.
        </p>
      )}
    </ConfirmDialog>
  );
}
