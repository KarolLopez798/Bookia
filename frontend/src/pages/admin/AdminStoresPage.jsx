// Gestión de establecimientos (historia 3): tarjetas paginadas, alta, edición, inventario y baja
import { useState } from 'react';
import { ClockIcon, MapPinIcon, PhoneIcon, PlusIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useToast } from '../../hooks/useToast.js';
import { deleteStore, getStoreDeletionImpact, listStores } from '../../services/storesService.js';

const fetchStores = ({ page }) => listStores({ page });

function impactText(books) {
  if (books === 0) return 'No tiene libros asociados.';
  return `Se quitarán ${books} ${books === 1 ? 'libro' : 'libros'} de este establecimiento.`;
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
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchStores);
  const toast = useToast();
  const [deletion, setDeletion] = useState(null);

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
      toast.show('Establecimiento eliminado');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (deleteError) {
      setDeletion((current) => ({ ...current, busy: false, error: deleteError }));
    }
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[40px] leading-tight font-semibold">Establecimientos</h1>
        <Link
          to="/admin/stores/new"
          className="inline-flex min-h-11.5 items-center gap-2 rounded-full bg-accent px-5 font-bold text-white no-underline hover:bg-accent-dark hover:text-white"
        >
          <PlusIcon weight="duotone" size={18} aria-hidden="true" />
          Nuevo establecimiento
        </Link>
      </div>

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
      ) : loading ? (
        <p role="status" className="text-muted">
          Cargando establecimientos…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState title="Todavía no hay establecimientos" />
      ) : (
        <>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
            {data.items.map((store) => (
              <li
                key={store.id}
                className="flex flex-col gap-2.5 rounded-[20px] border border-line bg-white p-5.5 shadow-[0_2px_0_var(--color-line-strong)]"
              >
                <h2 className="font-display text-[22px] leading-tight font-semibold">
                  {store.name}
                </h2>
                <InfoLine icon={MapPinIcon}>{store.address}</InfoLine>
                <InfoLine icon={ClockIcon}>{store.opening_hours}</InfoLine>
                <InfoLine icon={PhoneIcon}>{store.phone ?? 'Sin teléfono'}</InfoLine>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Link
                    to={`/admin/stores/${store.id}/books`}
                    aria-label={`Inventario de ${store.name}`}
                    className="inline-flex min-h-10.5 items-center rounded-full bg-navy px-4 font-bold text-white no-underline hover:bg-navy/90 hover:text-white"
                  >
                    Inventario
                  </Link>
                  <Link
                    to={`/admin/stores/${store.id}/edit`}
                    aria-label={`Editar ${store.name}`}
                    className="inline-flex min-h-10.5 items-center rounded-full border-2 border-navy px-4 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy"
                  >
                    Editar
                  </Link>
                  <button
                    type="button"
                    onClick={() => askDelete(store)}
                    aria-label={`Eliminar ${store.name}`}
                    className="min-h-10.5 rounded-full px-3.5 font-bold text-danger hover:bg-danger-bg"
                  >
                    Eliminar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletion)}
        title={deletion ? `¿Eliminar «${deletion.store.name}»?` : ''}
        confirmLabel="Eliminar establecimiento"
        onConfirm={confirmDelete}
        onCancel={() => setDeletion(null)}
        busy={deletion?.busy}
        confirmDisabled={!deletion?.impact}
        error={deletion?.error}
      >
        {deletion?.impact ? (
          <p>
            <strong>{impactText(deletion.impact.books)}</strong> Los libros siguen en el catálogo.
            Esta acción no se puede deshacer, aunque quedará registrada en la auditoría.
          </p>
        ) : (
          !deletion?.error && <p className="text-muted">Comprobando sus libros…</p>
        )}
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
