// Inventario de un establecimiento (historia 3; FR-019 y FR-020): asociar libros con stock y
// precio propio, editarlos en línea y quitarlos con confirmación
import { useCallback, useState } from 'react';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Link, useParams } from 'react-router';
import { authorNames } from '../../components/BookCard.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { EntityPicker } from '../../components/EntityPicker.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { InventoryRow } from '../../components/InventoryRow.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useCurrency } from '../../hooks/useCurrency.js';
import { useStore } from '../../hooks/useStore.js';
import { useToast } from '../../hooks/useToast.js';
import { listBooks } from '../../services/booksService.js';
import {
  addStoreBook,
  listStoreBooks,
  removeStoreBook,
  updateStoreBook,
} from '../../services/storesService.js';
import { apiFieldErrors } from '../../utils/bookForm.js';
import { parseInventoryInput } from '../../utils/storeForm.js';
import { NotFoundPage } from '../NotFoundPage.jsx';

const CELL = 'px-4.5 py-3.5 font-bold';

/** Búsqueda del selector: cada libro se muestra como "Título · Autores". */
const searchBooks = ({ q }) =>
  listBooks({ q }).then((page) => ({
    ...page,
    items: page.items.map((book) => ({
      id: book.id,
      name: `${book.title} · ${authorNames(book.authors)}`,
    })),
  }));

const emptyAddForm = () => ({ book: null, stock: '', price: '' });

function AddBookForm({ storeId, onAdded }) {
  const [form, setForm] = useState(emptyAddForm());
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const { errors: inputErrors, input } = parseInventoryInput(form);
    if (!form.book) inputErrors.book_id = 'Elige un libro';
    setErrors(inputErrors);
    if (Object.keys(inputErrors).length > 0) return;

    setSubmitting(true);
    try {
      const body = { book_id: form.book.id, stock: input.stock };
      if (input.store_price_cents !== null) body.store_price_cents = input.store_price_cents;
      await addStoreBook(storeId, body);
      setForm(emptyAddForm());
      onAdded();
    } catch (error) {
      const fieldErrors = apiFieldErrors(error);
      setErrors(Object.keys(fieldErrors).length > 0 ? fieldErrors : { book_id: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-wrap items-start gap-3.5 rounded-[20px] border border-accent-line bg-accent-soft p-5.5"
    >
      <h2 className="flex-[1_1_100%] font-display text-[22px] font-semibold">Añadir libro</h2>
      <div className="min-w-0 flex-[999_1_320px]">
        <EntityPicker
          label="Libro (busca por título o autor)"
          value={form.book}
          onChange={(book) => setForm({ ...form, book })}
          search={searchBooks}
          error={errors.book_id}
        />
      </div>
      <FormField
        label="Stock *"
        inputMode="numeric"
        className="flex-[1_1_120px]"
        value={form.stock}
        onChange={(event) => setForm({ ...form, stock: event.target.value })}
        error={errors.stock}
      />
      <FormField
        label="Precio propio (opcional)"
        prefix="$"
        inputMode="decimal"
        placeholder="Usa el de referencia"
        className="flex-[1_1_200px]"
        value={form.price}
        onChange={(event) => setForm({ ...form, price: event.target.value })}
        error={errors.store_price_cents}
      />
      <button
        type="submit"
        disabled={submitting}
        className="mt-6.5 min-h-12 rounded-full bg-accent px-5.5 font-bold text-white hover:bg-accent-dark disabled:opacity-70"
      >
        {submitting ? 'Añadiendo…' : 'Añadir'}
      </button>
    </form>
  );
}

export function StoreInventoryPage() {
  const { id } = useParams();
  const { store, notFound } = useStore(id);
  const fetchItems = useCallback(({ page }) => listStoreBooks(id, { page }), [id]);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchItems);
  const currency = useCurrency();
  const toast = useToast();
  const [removal, setRemoval] = useState(null);

  async function saveItem(item, input) {
    const saved = await updateStoreBook(id, item.book_id, input);
    toast.show('Inventario actualizado');
    reload();
    return saved;
  }

  async function confirmRemove() {
    setRemoval((current) => ({ ...current, busy: true, error: null }));
    try {
      await removeStoreBook(id, removal.item.book_id);
      setRemoval(null);
      toast.show('Libro quitado del establecimiento');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (removeError) {
      setRemoval((current) => ({ ...current, busy: false, error: removeError }));
    }
  }

  if (notFound) return <NotFoundPage />;
  const total = data?.total ?? 0;

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5.5 px-4 pt-8 pb-16 sm:px-6">
      <Link to="/admin/stores" className="flex items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a establecimientos
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[34px] leading-tight font-semibold sm:text-[40px]">
          Inventario{store ? ` · ${store.name}` : ''}
        </h1>
        {data && (
          <p className="text-muted">
            {total} {total === 1 ? 'libro asociado' : 'libros asociados'}
          </p>
        )}
      </div>

      <AddBookForm
        storeId={id}
        onAdded={() => {
          toast.show('Libro añadido al establecimiento');
          reload();
        }}
      />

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
        <EmptyState title="Este establecimiento todavía no tiene libros" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[20px] border border-line bg-white">
            <table className="w-full min-w-215 border-collapse text-[15px]">
              <thead>
                <tr className="bg-table-head text-left">
                  <th scope="col" className={CELL}>
                    Libro
                  </th>
                  <th scope="col" className={CELL}>
                    Stock
                  </th>
                  <th scope="col" className={CELL}>
                    Precio propio
                  </th>
                  <th scope="col" className={`${CELL} text-right`}>
                    Precio en tienda
                  </th>
                  <th scope="col" className={CELL}>
                    Disponibilidad
                  </th>
                  <th scope="col" className={`${CELL} text-right`}>
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <InventoryRow
                    key={`${item.book_id}-${item.stock}-${item.store_price_cents}`}
                    item={item}
                    currency={currency}
                    onSave={saveItem}
                    onRemove={(target) => setRemoval({ item: target, busy: false, error: null })}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(removal)}
        title={removal ? `¿Quitar «${removal.item.title}» de este establecimiento?` : ''}
        confirmLabel="Quitar libro"
        busyLabel="Quitando…"
        onConfirm={confirmRemove}
        onCancel={() => setRemoval(null)}
        busy={removal?.busy}
        error={removal?.error}
      >
        <p>El libro seguirá en el catálogo; solo deja de estar disponible en esta tienda.</p>
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
