// Inventario de la librería de la sesión (/store/inventory; FR-021 y FR-022): añadir libros del
// catálogo, editar stock y precio en línea, la ficha local y retirar ofertas. Trasladada desde la
// página de administración de V1. Con la librería suspendida es de solo lectura (FR-037).
// Por debajo de 1024 px cada libro es una tarjeta en lugar de una fila de la tabla (H9)
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react';
import { Link, useSearchParams } from 'react-router';
import { AddInventoryBookForm, toBookOption } from '../../components/AddInventoryBookForm.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { InventoryCard } from '../../components/InventoryCard.jsx';
import { InventoryRow } from '../../components/InventoryRow.jsx';
import { LocalDetailsDialog } from '../../components/LocalDetailsDialog.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { StoreSuspendedNotice } from '../../components/StoreSuspendedNotice.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useCurrency } from '../../hooks/useCurrency.js';
import { WIDE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useMyStore } from '../../hooks/useMyStore.js';
import { useToast } from '../../hooks/useToast.js';
import { getBook } from '../../services/booksService.js';
import { listMyBooks, removeMyBook, updateMyBook } from '../../services/myStoreService.js';

const CELL = 'px-4.5 py-3.5 font-bold';
const HEADERS = ['Libro', 'Stock', 'Precio de la tienda', 'Precio en tienda', 'Disponibilidad'];
const fetchItems = ({ q, page }) => listMyBooks({ q, page });

/** Libro preseleccionado con ?add=<id> (al volver de «Proponer un libro»). */
function usePreselectedBook() {
  const [searchParams] = useSearchParams();
  const addId = searchParams.get('add');
  const [book, setBook] = useState(null);
  useEffect(() => {
    if (!addId) return undefined;
    let active = true;
    getBook(addId)
      .then((found) => active && setBook(toBookOption(found)))
      .catch(() => active && setBook(null));
    return () => {
      active = false;
    };
  }, [addId]);
  return book;
}

export function StoreInventoryPage() {
  const { store, suspended } = useMyStore();
  const { q, page, data, loading, error, setQuery, setPage, reload } = useAdminList(fetchItems);
  const preselected = usePreselectedBook();
  const currency = useCurrency();
  const wide = useMediaQuery(WIDE_QUERY);
  const toast = useToast();
  const [removal, setRemoval] = useState(null);
  const [localItem, setLocalItem] = useState(null);
  const [search, setSearch] = useState(q);

  const saveItem = useCallback(
    async (item, input) => {
      const saved = await updateMyBook(item.book_id, input);
      toast.show(
        saved.pending_price_cents == null
          ? 'Inventario actualizado'
          : 'Inventario actualizado. El precio nuevo espera la revisión del administrador',
      );
      reload();
      return saved;
    },
    [reload, toast],
  );

  async function confirmRemove() {
    setRemoval((current) => ({ ...current, busy: true, error: null }));
    try {
      await removeMyBook(removal.item.book_id);
      setRemoval(null);
      toast.show('Libro retirado de tu inventario');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (removeError) {
      setRemoval((current) => ({ ...current, busy: false, error: removeError }));
    }
  }

  const total = data?.total ?? 0;
  const itemProps = (item) => ({
    item,
    currency,
    readOnly: suspended,
    onSave: saveItem,
    onEditLocal: setLocalItem,
    onRemove: (target) => setRemoval({ item: target, busy: false, error: null }),
  });
  const itemKey = (item) => `${item.book_id}-${item.stock}-${item.store_price_cents}`;

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5.5 px-4 pt-8 pb-16 sm:px-6">
      <Link to="/store" className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a mi librería
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[34px] leading-tight font-medium sm:text-[40px]">
            Inventario{store ? ` · ${store.name}` : ''}
          </h1>
          {data && (
            <p className="text-muted">
              {total} {total === 1 ? 'libro' : 'libros'}
            </p>
          )}
        </div>
        {!suspended && (
          <Link to="/store/inventory/propose" className="btn btn-secondary">
            <PlusIcon weight="duotone" size={18} aria-hidden="true" />
            Proponer un libro nuevo
          </Link>
        )}
      </div>

      {suspended ? (
        <StoreSuspendedNotice reason={store.suspension_reason} />
      ) : (
        <AddInventoryBookForm
          initialBook={preselected}
          onAdded={(created) => {
            toast.show(
              created?.pending_price_cents == null
                ? 'Libro añadido a tu inventario'
                : 'Libro añadido. No se publicará hasta que el administrador revise su precio',
            );
            reload();
          }}
        />
      )}

      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(search.trim());
        }}
        className="flex flex-wrap gap-2"
      >
        <label htmlFor="inventory-search" className="sr-only">
          Buscar en mi inventario
        </label>
        <input
          id="inventory-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por título o autor"
          className="field min-w-0 flex-[1_1_260px]"
        />
        <button type="submit" className="btn btn-primary">
          Buscar
        </button>
      </form>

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
          Cargando el inventario…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={q ? 'Ningún libro de tu inventario coincide' : 'Tu inventario está vacío'}
          description={q ? undefined : 'Añade libros del catálogo con su stock y su precio.'}
        />
      ) : (
        <>
          {wide ? (
            <div className="overflow-x-auto rounded-md border border-line bg-white">
              <table className="w-full min-w-215 border-collapse text-[15px]">
                <thead>
                  <tr className="bg-table-head text-left">
                    {HEADERS.map((header) => (
                      <th key={header} scope="col" className={CELL}>
                        {header}
                      </th>
                    ))}
                    <th scope="col" className={`${CELL} text-right`}>
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <InventoryRow key={itemKey(item)} {...itemProps(item)} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ul aria-label="Libros del inventario" className="grid gap-3 sm:grid-cols-2">
              {data.items.map((item) => (
                <InventoryCard key={itemKey(item)} {...itemProps(item)} />
              ))}
            </ul>
          )}
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <LocalDetailsDialog
        item={localItem}
        onClose={() => setLocalItem(null)}
        onSaved={() => {
          setLocalItem(null);
          toast.show('Ficha local guardada');
          reload();
        }}
      />
      <ConfirmDialog
        open={Boolean(removal)}
        title={removal ? `¿Retirar «${removal.item.title}» de tu inventario?` : ''}
        confirmLabel="Retirar libro"
        busyLabel="Retirando…"
        onConfirm={confirmRemove}
        onCancel={() => setRemoval(null)}
        busy={removal?.busy}
        error={removal?.error}
      >
        <p>El libro seguirá en el catálogo; solo deja de ofrecerse en tu librería.</p>
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
