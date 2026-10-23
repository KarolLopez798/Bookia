// Administración de librerías (/admin/stores; FR-025 y FR-036): estado, propietario, número de
// libros, suspender o activar (M4), asignar las tiendas de V1 sin propietario y retirarlas. En V2
// las tiendas nacen al aprobar una solicitud y su inventario lo gestiona la propia librería
import { useCallback, useState } from 'react';
import { BooksIcon, ClockIcon, MapPinIcon, PhoneIcon, UserIcon } from '@phosphor-icons/react';
import { useSearchParams } from 'react-router';
import { AssignOwnerDialog } from '../../components/AssignOwnerDialog.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StoreStatusDialog } from '../../components/StoreStatusDialog.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useToast } from '../../hooks/useToast.js';
import { deleteStore, getStoreDeletionImpact, listStores } from '../../services/storesService.js';

const STATUS_LABELS = { active: 'Activa', suspended: 'Suspendida' };

function impactText(books) {
  if (books === 0) return 'No tiene libros en su inventario.';
  return `Se retirarán ${books} ${books === 1 ? 'oferta' : 'ofertas'} de este establecimiento.`;
}

// Las reservas activas se cancelan con aviso al lector (research V2-R15)
function reservationsImpactText(active = 0) {
  if (active === 0) return '';
  return active === 1
    ? 'Se cancelará 1 reserva activa y se avisará al lector.'
    : `Se cancelarán ${active} reservas activas y se avisará a los lectores.`;
}

function InfoLine({ icon: Icon, children }) {
  return (
    <span className="flex items-start gap-1.5 text-[15px] text-muted">
      <Icon weight="duotone" size={18} className="mt-0.5 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export function AdminStoresPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const onlyWithoutOwner = searchParams.get('owner') === 'none';
  const fetchPage = useCallback(
    ({ page }) => listStores({ page, owner: onlyWithoutOwner ? 'none' : undefined }),
    [onlyWithoutOwner],
  );
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);
  const toast = useToast();
  const [deletion, setDeletion] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [changingStatus, setChangingStatus] = useState(null);

  async function askDelete(store) {
    setDeletion({ store, impact: null, error: null, busy: false });
    try {
      const impact = await getStoreDeletionImpact(store.id);
      setDeletion((current) => current && { ...current, impact });
    } catch (impactError) {
      setDeletion((current) => current && { ...current, error: impactError });
    }
  }

  async function confirmDelete() {
    setDeletion((current) => ({ ...current, busy: true, error: null }));
    try {
      await deleteStore(deletion.store.id);
      setDeletion(null);
      toast.show('Establecimiento retirado');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (deleteError) {
      setDeletion((current) => ({ ...current, busy: false, error: deleteError }));
    }
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Librerías</h1>
      <label className="flex items-center gap-2.5 self-start font-bold">
        <input
          type="checkbox"
          checked={onlyWithoutOwner}
          onChange={(event) => setSearchParams(event.target.checked ? { owner: 'none' } : {})}
          className="size-5"
        />
        Solo las tiendas sin propietario
      </label>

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
          Cargando librerías…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={
            onlyWithoutOwner ? 'Todas las tiendas tienen propietario' : 'Todavía no hay librerías'
          }
          description="Las librerías se crean al aprobar una solicitud."
        />
      ) : (
        <>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
            {data.items.map((store) => (
              <li
                key={store.id}
                className="flex flex-col gap-2.5 rounded-[20px] border border-line bg-white p-5.5 shadow-[0_2px_0_var(--color-line-strong)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-[22px] leading-tight font-semibold">
                    {store.name}
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-bold ${
                      store.status === 'active'
                        ? 'bg-ok-bg text-ok-fg'
                        : 'bg-danger-bg text-danger-fg'
                    }`}
                  >
                    {STATUS_LABELS[store.status]}
                  </span>
                </div>
                <InfoLine icon={UserIcon}>
                  {store.owner
                    ? `${store.owner.name} · ${store.owner.email}`
                    : 'Sin propietario (tienda de V1)'}
                </InfoLine>
                <InfoLine icon={MapPinIcon}>{store.address}</InfoLine>
                <InfoLine icon={ClockIcon}>{store.opening_hours}</InfoLine>
                <InfoLine icon={PhoneIcon}>{store.phone ?? 'Sin teléfono'}</InfoLine>
                <InfoLine icon={BooksIcon}>
                  {store.books} {store.books === 1 ? 'libro' : 'libros'} en inventario
                </InfoLine>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setChangingStatus(store)}
                    aria-label={`${store.status === 'active' ? 'Suspender' : 'Activar'} ${store.name}`}
                    className={`min-h-10.5 rounded-full border-2 px-4 font-bold ${
                      store.status === 'active'
                        ? 'border-danger text-danger hover:bg-danger-bg'
                        : 'border-navy text-navy hover:bg-navy/5'
                    }`}
                  >
                    {store.status === 'active' ? 'Suspender' : 'Activar'}
                  </button>
                  {!store.owner && (
                    <button
                      type="button"
                      onClick={() => setAssigning(store)}
                      aria-label={`Asignar propietario a ${store.name}`}
                      className="min-h-10.5 rounded-full bg-navy px-4 font-bold text-white hover:bg-navy/90"
                    >
                      Asignar propietario
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => askDelete(store)}
                    aria-label={`Retirar ${store.name}`}
                    className="min-h-10.5 rounded-full px-3.5 font-bold text-danger hover:bg-danger-bg"
                  >
                    Retirar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <AssignOwnerDialog
        store={assigning}
        onClose={() => setAssigning(null)}
        onAssigned={() => {
          setAssigning(null);
          toast.show('Propietario asignado');
          reload();
        }}
      />
      <StoreStatusDialog
        store={changingStatus}
        onClose={() => setChangingStatus(null)}
        onDone={(message) => {
          setChangingStatus(null);
          toast.show(message);
          reload();
        }}
      />
      <ConfirmDialog
        open={Boolean(deletion)}
        title={deletion ? `¿Retirar «${deletion.store.name}»?` : ''}
        confirmLabel="Retirar establecimiento"
        busyLabel="Retirando…"
        onConfirm={confirmDelete}
        onCancel={() => setDeletion(null)}
        busy={deletion?.busy}
        confirmDisabled={!deletion?.impact}
        error={deletion?.error}
      >
        {deletion?.impact ? (
          <p>
            <strong>{impactText(deletion.impact.books)}</strong> Los libros siguen en el catálogo
            {deletion.store.owner ? ' y la cuenta propietaria vuelve a ser de lector' : ''}. Esta
            acción no se puede deshacer, aunque quedará registrada en la auditoría.
            {deletion.impact.active_reservations > 0 && (
              <strong className="mt-2 block">
                {reservationsImpactText(deletion.impact.active_reservations)}
              </strong>
            )}
          </p>
        ) : (
          !deletion?.error && <p className="text-muted">Comprobando su inventario…</p>
        )}
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
