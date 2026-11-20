// Gestión de libros (historia 2): listado con búsqueda, alta, edición y baja con confirmación.
// Por debajo de 1024 px cada libro es una tarjeta en lugar de una fila de la tabla (H9)
import { useState } from 'react';
import { PlusIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { authorNames } from '../../components/BookCard.jsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { SearchBar } from '../../components/SearchBar.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useCurrency } from '../../hooks/useCurrency.js';
import { WIDE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useToast } from '../../hooks/useToast.js';
import { deleteBook, getBookDeletionImpact, listBooks } from '../../services/booksService.js';
import { formatPrice } from '../../utils/formatPrice.js';

const fetchBooks = ({ q, page }) => listBooks({ q, page });
const CELL = 'px-4.5 py-3';

function impactText(stores) {
  if (stores === 0) return 'No está en ningún establecimiento.';
  return `Se quitará de ${stores} ${stores === 1 ? 'establecimiento' : 'establecimientos'}.`;
}

/** Reservas activas que se cancelan con el libro, avisando a los lectores (M4, research V2-R15). */
export function reservationsImpactText({ active_reservations: reservations = 0 }) {
  if (!reservations) return '';
  return reservations === 1
    ? 'Se cancelará 1 reserva activa y se avisará al lector.'
    : `Se cancelarán ${reservations} reservas activas y se avisará a los lectores.`;
}

/** Favoritos y reseñas que se borran con el libro (M5, research V2-R15). */
export function communityImpactText({ favorites = 0, reviews = 0 }) {
  const parts = [];
  if (favorites) parts.push(`${favorites} ${favorites === 1 ? 'favorito' : 'favoritos'}`);
  if (reviews) parts.push(`${reviews} ${reviews === 1 ? 'reseña' : 'reseñas'}`);
  return parts.length ? `También se borrarán ${parts.join(' y ')}.` : '';
}

const GENRE_CHIP =
  'rounded-full bg-chip px-2.5 py-0.5 text-[13px] font-bold whitespace-nowrap text-ink';
const referencePrice = (book, currency) =>
  book.price_cents == null ? '—' : formatPrice(book.price_cents, currency);

/** Tarjeta de un libro en el móvil: los mismos datos y acciones que la fila de la tabla. */
function AdminBookCard({ book, currency, onDelete }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-md border border-line bg-white p-3.5">
      <div className="flex flex-col gap-0.5">
        <span className="font-display text-lg leading-tight font-medium">{book.title}</span>
        <span className="text-sm text-muted">{authorNames(book.authors)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span className={GENRE_CHIP}>{book.genre?.name}</span>
        <span className="tabular-nums">{book.isbn ? `ISBN ${book.isbn}` : 'Sin ISBN'}</span>
      </div>
      <p className="flex justify-between gap-2 border-t border-line pt-2.5 text-[15px]">
        <span>Precio de referencia</span>
        <span className="font-bold tabular-nums">{referencePrice(book, currency)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          to={`/admin/books/${book.id}/edit`}
          aria-label={`Editar ${book.title}`}
          className="btn btn-secondary btn-sm flex-1"
        >
          Editar
        </Link>
        <button
          type="button"
          onClick={() => onDelete(book)}
          aria-label={`Eliminar ${book.title}`}
          className="btn btn-danger btn-sm"
        >
          Eliminar
        </button>
      </div>
    </li>
  );
}

export function AdminBooksPage() {
  const { q, page, data, loading, error, setQuery, setPage, reload } = useAdminList(fetchBooks);
  const currency = useCurrency();
  const wide = useMediaQuery(WIDE_QUERY);
  const toast = useToast();
  const [deletion, setDeletion] = useState(null);

  async function askDelete(book) {
    setDeletion({ book, impact: null, error: null, busy: false });
    try {
      const impact = await getBookDeletionImpact(book.id);
      setDeletion((current) => current && { ...current, impact });
    } catch (impactError) {
      setDeletion((current) => current && { ...current, error: impactError });
    }
  }

  async function confirmDelete() {
    setDeletion((current) => ({ ...current, busy: true, error: null }));
    try {
      await deleteBook(deletion.book.id);
      setDeletion(null);
      toast.show('Libro eliminado');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (deleteError) {
      setDeletion((current) => ({ ...current, busy: false, error: deleteError }));
    }
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[40px] leading-tight font-medium">Libros</h1>
        <Link to="/admin/books/new" className="btn btn-primary">
          <PlusIcon weight="duotone" size={18} aria-hidden="true" />
          Nuevo libro
        </Link>
      </div>

      <div className="flex max-w-130">
        <SearchBar value={q} onSearch={setQuery} />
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
          Cargando libros…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No hay libros que coincidan"
          action={
            q && (
              <button type="button" onClick={() => setQuery('')} className="btn btn-secondary">
                Limpiar búsqueda
              </button>
            )
          }
        />
      ) : (
        <>
          {wide ? (
            <div className="overflow-x-auto rounded-md border border-line bg-white">
              <table className="w-full min-w-190 border-collapse text-[15px]">
                <thead>
                  <tr className="bg-table-head text-left">
                    <th scope="col" className={`${CELL} font-bold`}>
                      Título
                    </th>
                    <th scope="col" className={`${CELL} font-bold`}>
                      Autores
                    </th>
                    <th scope="col" className={`${CELL} font-bold`}>
                      Categoría
                    </th>
                    <th scope="col" className={`${CELL} font-bold`}>
                      ISBN
                    </th>
                    <th scope="col" className={`${CELL} text-right font-bold`}>
                      Precio de referencia
                    </th>
                    <th scope="col" className={`${CELL} text-right font-bold`}>
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((book) => (
                    <tr key={book.id} className="border-t border-line">
                      <td className={`${CELL} font-display text-[17px] font-medium`}>
                        {book.title}
                      </td>
                      <td className={`${CELL} text-muted`}>{authorNames(book.authors)}</td>
                      <td className={CELL}>
                        <span className={GENRE_CHIP}>{book.genre?.name}</span>
                      </td>
                      <td className={`${CELL} text-muted tabular-nums`}>
                        {book.isbn ?? 'Sin ISBN'}
                      </td>
                      <td className={`${CELL} text-right font-bold tabular-nums`}>
                        {referencePrice(book, currency)}
                      </td>
                      <td className="px-4.5 py-2 text-right whitespace-nowrap">
                        <Link
                          to={`/admin/books/${book.id}/edit`}
                          aria-label={`Editar ${book.title}`}
                          className="btn btn-ghost btn-sm"
                        >
                          Editar
                        </Link>
                        <button
                          type="button"
                          onClick={() => askDelete(book)}
                          aria-label={`Eliminar ${book.title}`}
                          className="btn btn-danger btn-sm"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ul aria-label="Libros" className="grid gap-3 sm:grid-cols-2">
              {data.items.map((book) => (
                <AdminBookCard key={book.id} book={book} currency={currency} onDelete={askDelete} />
              ))}
            </ul>
          )}
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletion)}
        title={deletion ? `¿Eliminar «${deletion.book.title}»?` : ''}
        confirmLabel="Eliminar libro"
        onConfirm={confirmDelete}
        onCancel={() => setDeletion(null)}
        busy={deletion?.busy}
        confirmDisabled={!deletion?.impact}
        error={deletion?.error}
      >
        {deletion?.impact ? (
          <p>
            <strong>{impactText(deletion.impact.stores)}</strong>{' '}
            {reservationsImpactText(deletion.impact)} {communityImpactText(deletion.impact)} Esta
            acción no se puede deshacer, aunque quedará registrada en la auditoría.
          </p>
        ) : (
          !deletion?.error && <p className="text-muted">Comprobando dónde está el libro…</p>
        )}
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
