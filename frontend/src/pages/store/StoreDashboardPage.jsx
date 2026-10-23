// Panel de la librería (/store): estado, datos, reservas pendientes (M4) y accesos
import {
  BooksIcon,
  BookmarkSimpleIcon,
  ClockIcon,
  GearIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { StoreSuspendedNotice } from '../../components/StoreSuspendedNotice.jsx';
import { useMyStore } from '../../hooks/useMyStore.js';
import { listStoreReservations } from '../../services/reservationsService.js';

const CARD = 'flex flex-col gap-3 rounded-3xl border border-line bg-white p-6 sm:p-7';
const ACTION =
  'flex min-h-20 items-center gap-3 rounded-[18px] border-2 border-navy px-5 py-4 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy';

function InfoLine({ icon: Icon, children }) {
  return (
    <span className="flex items-start gap-2 text-[15px] text-muted">
      <Icon weight="duotone" size={18} className="mt-0.5 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

/** Acceso a las reservas con el número de solicitudes pendientes de respuesta. */
function PendingReservationsLink() {
  const [pending, setPending] = useState(null);

  useEffect(() => {
    let active = true;
    listStoreReservations({ status: 'pending' })
      .then((result) => active && setPending(result.total))
      .catch(() => {
        // Sin el número, el acceso sigue funcionando
      });
    return () => {
      active = false;
    };
  }, []);

  let detail = '';
  if (pending === 0) detail = 'Sin solicitudes pendientes';
  else if (pending) detail = `${pending} ${pending === 1 ? 'pendiente' : 'pendientes'}`;
  return (
    <Link to="/store/reservations" className={ACTION}>
      <BookmarkSimpleIcon weight="duotone" size={28} aria-hidden="true" />
      <span className="flex flex-col">
        Reservas
        {detail && <span className="text-sm font-semibold text-muted">{detail}</span>}
      </span>
    </Link>
  );
}

export function StoreDashboardPage() {
  const { store, error, reload, suspended } = useMyStore();

  if (error) {
    return (
      <div className="mx-auto max-w-290 px-4 py-9 sm:px-6">
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className="font-bold underline">
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      </div>
    );
  }
  if (!store) {
    return (
      <p role="status" className="mx-auto max-w-290 px-4 py-9 text-muted sm:px-6">
        Cargando tu librería…
      </p>
    );
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-bold tracking-wide text-accent uppercase">Mi librería</p>
        <h1 className="font-display text-[34px] leading-tight font-semibold sm:text-[40px]">
          {store.name}
        </h1>
      </div>
      {suspended && <StoreSuspendedNotice reason={store.suspension_reason} />}

      <section aria-labelledby="data-title" className={CARD}>
        <h2 id="data-title" className="font-display text-2xl font-semibold">
          Datos del establecimiento
        </h2>
        <InfoLine icon={MapPinIcon}>{store.address}</InfoLine>
        <InfoLine icon={ClockIcon}>{store.opening_hours}</InfoLine>
        <InfoLine icon={PhoneIcon}>{store.phone ?? 'Sin teléfono'}</InfoLine>
        <p className="text-[15px]">
          Plazo de recogida de las reservas: <strong>{store.pickup_window_days} días</strong>
        </p>
      </section>

      <nav aria-label="Gestión de la librería" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PendingReservationsLink />
        <Link to="/store/inventory" className={ACTION}>
          <BooksIcon weight="duotone" size={28} aria-hidden="true" />
          Inventario
        </Link>
        {!suspended && (
          <Link to="/store/inventory/propose" className={ACTION}>
            <PlusIcon weight="duotone" size={28} aria-hidden="true" />
            Proponer un libro nuevo
          </Link>
        )}
        <Link to="/store/settings" className={ACTION}>
          <GearIcon weight="duotone" size={28} aria-hidden="true" />
          Ajustes
        </Link>
      </nav>
    </div>
  );
}
