// Nombrar administrador a un lector, o retirar el rol (V3, FR-023). Al nombrarlo muestra qué pierde
// como lector: el administrador no reserva ni solicita librerías
import { useEffect, useState } from 'react';
import { getDeactivationImpact, grantAdmin, revokeAdmin } from '../services/usersService.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { impactLines } from './UserStatusDialog.jsx';

/** `user` abre el diálogo: nombrar si es lector, retirar si es administrador. */
export function UserRoleDialog({ user, onClose, onDone }) {
  const [impact, setImpact] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const granting = user?.role === 'user';

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    setImpact(null);
    setError(null);
    if (user.role === 'user') {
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
      await (granting ? grantAdmin(user.id) : revokeAdmin(user.id));
      onDone(
        granting
          ? `${user.name} ya tiene acceso de administración`
          : `${user.name} ya no tiene acceso de administración`,
      );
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
      title={
        granting ? `¿Dar acceso de administración a ${name}?` : `¿Retirar el acceso a ${name}?`
      }
      confirmLabel={granting ? 'Hacer administrador' : 'Retirar acceso'}
      busyLabel="Guardando…"
      tone={granting ? 'primary' : 'danger'}
      onConfirm={confirm}
      onCancel={onClose}
      busy={busy}
      confirmDisabled={granting && !impact}
      error={error}
    >
      {granting ? (
        <div className="flex flex-col gap-3">
          <p>
            Podrá hacer lo mismo que tú: gestionar el catálogo, las librerías, las reseñas y las
            cuentas, también la tuya. Dejará de reservar, reseñar y guardar favoritos.
          </p>
          {!impact && !error && <p className="text-muted">Comprobando qué se verá afectado…</p>}
          {lines.length > 0 && (
            <ul className="flex list-disc flex-col gap-1 pl-5 font-semibold">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p>Volverá a ser lector y perderá el acceso a la administración en su siguiente acción.</p>
      )}
    </ConfirmDialog>
  );
}
