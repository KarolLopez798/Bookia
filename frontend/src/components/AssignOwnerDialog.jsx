// Asignar una tienda de V1 sin propietario (FR-025). Los candidatos son los lectores con una
// solicitud pendiente, que se rechaza sola al asignar (decisión de M3); no hay listado de usuarios
// hasta M6
import { useEffect, useState } from 'react';
import { assignStoreOwner } from '../services/storesService.js';
import { listApplications } from '../services/storeApplicationsService.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';

export function AssignOwnerDialog({ store, onClose, onAssigned }) {
  const [candidates, setCandidates] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!store) return undefined;
    let active = true;
    setCandidates(null);
    setSelected(null);
    setError(null);
    listApplications({ status: 'pending' })
      .then((page) => active && setCandidates(page.items.filter((item) => item.user)))
      .catch((loadError) => active && setError(loadError));
    return () => {
      active = false;
    };
  }, [store]);

  async function assign() {
    setBusy(true);
    setError(null);
    try {
      onAssigned(await assignStoreOwner(store.id, selected));
    } catch (assignError) {
      setError(assignError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open={Boolean(store)}
      title={store ? `Asignar «${store.name}»` : ''}
      confirmLabel="Asignar propietario"
      busyLabel="Asignando…"
      tone="primary"
      onConfirm={assign}
      onCancel={onClose}
      busy={busy}
      confirmDisabled={!selected}
      error={error}
    >
      {!candidates ? (
        !error && <p className="text-muted">Cargando solicitudes pendientes…</p>
      ) : candidates.length === 0 ? (
        <p>No hay lectores con una solicitud pendiente a quienes asignar esta tienda.</p>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px]">
            Elige el lector. Su solicitud pendiente se cerrará como rechazada, porque recibe este
            establecimiento en su lugar.
          </legend>
          {candidates.map((application) => (
            <label
              key={application.id}
              className="flex cursor-pointer items-start gap-3 rounded-[14px] border-2 border-line px-4 py-3 has-[:checked]:border-navy"
            >
              <input
                type="radio"
                name="owner"
                value={application.user.id}
                checked={selected === application.user.id}
                onChange={() => setSelected(application.user.id)}
                className="mt-1.5"
              />
              <span>
                <span className="block font-bold">{application.user.name}</span>
                <span className="block text-sm text-muted">
                  {application.user.email} · solicitó «{application.store_name}»
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </ConfirmDialog>
  );
}
