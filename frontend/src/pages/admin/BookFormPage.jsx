// Alta y edición de libros por el administrador (historia 2; FR-013 a FR-016). El formulario está
// en components/BookForm.jsx; un 401 (sesión caducada) lleva al login sin guardar nada
import { useNavigate, useParams } from 'react-router';
import { BookForm } from '../../components/BookForm.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { useBook } from '../../hooks/useBook.js';
import { bookToForm, emptyBookForm } from '../../utils/bookForm.js';
import { NotFoundPage } from '../NotFoundPage.jsx';

const BACK = { to: '/admin/books', label: 'Volver a libros' };

function AdminBookForm({ bookId, initialValues }) {
  const navigate = useNavigate();
  return (
    <BookForm
      bookId={bookId}
      initialValues={initialValues}
      heading={bookId ? 'Editar libro' : 'Nuevo libro'}
      back={BACK}
      onSaved={() => navigate(BACK.to, { state: { toast: 'Libro guardado' } })}
      useLabel="Editar este libro"
      onUse={(book) => navigate(`/admin/books/${book.id}/edit`)}
    />
  );
}

export function BookFormPage() {
  const { id } = useParams();
  return id ? <EditBook id={id} /> : <AdminBookForm initialValues={emptyBookForm()} />;
}

function EditBook({ id }) {
  const { book, loading, error, notFound, reload } = useBook(id);
  if (notFound) return <NotFoundPage />;
  if (error) {
    return (
      <div className="mx-auto max-w-205 px-4 py-9 sm:px-6">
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
  if (loading || !book) {
    return (
      <p role="status" className="mx-auto max-w-205 px-4 py-9 text-muted sm:px-6">
        Cargando el libro…
      </p>
    );
  }
  return <AdminBookForm bookId={id} initialValues={bookToForm(book)} />;
}
