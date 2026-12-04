// Desactivar o reactivar una cuenta desde la administración (V3, FR-002 y FR-003). Al desactivar
// muestra qué se verá afectado y admite un motivo opcional, que queda en el registro de acciones
import { useEffect, useState } from 'react';
import { deactivateUser, getDeactivationImpact, reactivateUser } from '../services/usersService.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { FormField } from './FormField.jsx';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Consecuencias de desactivar la cuenta, en frases. */
export function impactLines({ active_reservations: active, pending_application: applied, store }) {
  const lines = [];
  if (active > 0) {
    lines.push(`Se cancelará${active === 1 ? '' : 'n'} ${plural(active, 'reserva', 'reservas')}.`);
  }
  if (applied) lines.push('Se rechazará su solicitud de librería.');
  if (store?.status === 'active') {
    lines.push(`Se suspenderá su librería «${store.name}».`);
    if (store.pending_reservations > 0) {
      const count = store.pending_reservations;
      lines.push(
        `Se rechazará${count === 1 ? '' : 'n'} ${plural(count, 'reserva pendiente', 'reservas pendientes')} de sus lectores.`,
      );
    }
  }
  if (store?.accepted_reservations > 0) {
    const count = store.accepted_reservations;
    lines.push(
      `Nadie podrá confirmar la recogida de ${plural(count, 'reserva aceptada', 'reservas aceptadas')}: ${
        count === 1 ? 'vencerá' : 'vencerán'
      } en su fecha límite si no reactivas la cuenta.`,
    );
  }
  return lines;
}

/** `user` abre el diálogo: desactivar si está activa, reactivar si está desactivada. */
export function UserStatusDialog({ user, onClose, onDone }) {
  const [impact, setImpact] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const disabling = user?.status === 'active';

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    setImpact(null);
    setReason('');
    setError(null);
    if (user.status === 'active') {
      getDeactivationImpact(user.id)
        .then((result) => active && setImpact(result))
        .catch((loadError) => active && setError(loadError));
    }
    return () => {
      active = false;
    };
  }, [user]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      if (disabling) await deactivateUser(user.id, reason.trim());
      else await reactivateUser(user.id);
      onDone(disabling ? 'Cuenta desactivada' : 'Cuenta reactivada');
    } catch (actionError) {
      setError(actionError);
    } finally {
      setBusy(false);
    }
  }

  const name = user?.name ?? '';
  const lines = impact ? impactLines(impact) : [];
  return (
    <ConfirmDialog
      open={Boolean(user)}
      title={disabling ? `¿Desactivar la cuenta de ${name}?` : `¿Reactivar la cuenta de ${name}?`}
      confirmLabel={disabling ? 'Desactivar cuenta' : 'Reactivar cuenta'}
      busyLabel={disabling ? 'Desactivando…' : 'Reactivando…'}
      tone={disabling ? 'danger' : 'primary'}
      onConfirm={confirm}
      onCancel={onClose}
      busy={busy}
      confirmDisabled={disabling && !impact}
      error={error}
    >
      {disabling ? (
        <div className="flex flex-col gap-3">
          <p>No podrá iniciar sesión y perderá el acceso en su siguiente acción.</p>
          {!impact && !error && <p className="text-muted">Comprobando qué se verá afectado…</p>}
          {lines.length > 0 && (
            <ul className="flex list-disc flex-col gap-1 pl-5 font-semibold">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <FormField
            label="Motivo (opcional)"
            hint={
              impact?.store
                ? 'Queda en el registro de acciones y como motivo de la suspensión.'
                : 'Queda en el registro de acciones.'
            }
            multiline
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
      ) : (
        <p>
          Podrá volver a iniciar sesión con su contraseña. Las reservas canceladas no se recuperan
          y, si tiene una librería, seguirá suspendida hasta que la actives en Librerías.
        </p>
      )}
    </ConfirmDialog>
  );
}
