// Alta y edición de libros (historia 2; FR-013 a FR-016). Los errores de la API se muestran en
// su campo; un 401 (sesión caducada) lleva al login sin guardar nada (casos límite)
import { useEffect, useId, useState } from 'react';
import { ArrowLeftIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { Link, useNavigate, useParams } from 'react-router';
import { EntityPicker } from '../../components/EntityPicker.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { useBook } from '../../hooks/useBook.js';
import { createAuthor, listAuthors } from '../../services/authorsService.js';
import { createBook, updateBook } from '../../services/booksService.js';
import { listGenres } from '../../services/configService.js';
import { createPublisher, listPublishers } from '../../services/publishersService.js';
import {
  MAX_AUTHORS,
  apiFieldErrors,
  bookFormToInput,
  bookToForm,
  emptyBookForm,
  validateBookForm,
} from '../../utils/bookForm.js';
import { NotFoundPage } from '../NotFoundPage.jsx';

const BACK = '/admin/books';

export function BookFormPage() {
  const { id } = useParams();
  return id ? <EditBook id={id} /> : <BookForm initialValues={emptyBookForm()} />;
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
  return <BookForm bookId={id} initialValues={bookToForm(book)} />;
}

function useGenreOptions() {
  const [genres, setGenres] = useState([]);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    listGenres()
      .then((result) => active && setGenres(result))
      .catch((loadError) => active && setError(loadError));
    return () => {
      active = false;
    };
  }, []);
  return { genres, error };
}

function BookForm({ bookId, initialValues }) {
  const isEdit = Boolean(bookId);
  const navigate = useNavigate();
  const genreId = useId();
  const { genres, error: genresError } = useGenreOptions();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (field) => (event) => setValues({ ...values, [field]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validateBookForm(values);
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      const input = bookFormToInput(values, { isEdit });
      await (isEdit ? updateBook(bookId, input) : createBook(input));
      navigate(BACK, { state: { toast: 'Libro guardado' } });
    } catch (saveError) {
      setErrors(apiFieldErrors(saveError));
      setFormError(saveError);
      setSubmitting(false);
    }
  }

  const selectClass = `min-h-12 rounded-[14px] border-2 px-3 text-base text-ink ${
    errors.genre_id ? 'border-danger bg-red-50' : 'border-field bg-white'
  }`;

  return (
    <div className="mx-auto flex max-w-205 flex-col gap-5 px-4 pt-8 pb-16 sm:px-6">
      <Link to={BACK} className="flex items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a libros
      </Link>
      <h1 className="font-display text-[40px] leading-tight font-semibold">
        {isEdit ? 'Editar libro' : 'Nuevo libro'}
      </h1>
      <p className="text-sm text-muted">Los campos con * son obligatorios.</p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col gap-5 rounded-3xl border border-line bg-white p-5 sm:p-7"
      >
        {formError && <ErrorMessage>{formError.message}</ErrorMessage>}

        <FormField
          label="Título *"
          value={values.title}
          maxLength={300}
          onChange={setField('title')}
          error={errors.title}
        />

        <EntityPicker
          label="Autores *"
          multiple
          value={values.authors}
          onChange={(authors) => setValues({ ...values, authors })}
          search={listAuthors}
          create={createAuthor}
          createLabel="Crear autor"
          maxItems={MAX_AUTHORS}
          hint="En el orden en que deben aparecer. Busca uno existente o créalo."
          error={errors.author_ids}
        />

        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={genreId} className="text-sm font-bold">
              Género *
            </label>
            <select
              id={genreId}
              value={values.genre_id}
              onChange={setField('genre_id')}
              aria-invalid={errors.genre_id ? true : undefined}
              className={selectClass}
            >
              <option value="">Elige un género</option>
              {genres.map((genre) => (
                <option key={genre.id} value={genre.id}>
                  {genre.name}
                </option>
              ))}
            </select>
            {(errors.genre_id || genresError) && (
              <span className="flex items-center gap-1.5 text-sm font-semibold text-danger-fg">
                <WarningCircleIcon weight="duotone" size={18} aria-hidden="true" />
                {errors.genre_id ?? 'No se pudieron cargar los géneros'}
              </span>
            )}
          </div>

          <EntityPicker
            label="Editorial"
            value={values.publisher}
            onChange={(publisher) => setValues({ ...values, publisher })}
            search={listPublishers}
            create={createPublisher}
            createLabel="Crear editorial"
            hint="Busca una existente o créala igual que un autor."
            error={errors.publisher_id}
          />

          <FormField
            label="ISBN *"
            value={values.isbn}
            onChange={setField('isbn')}
            error={errors.isbn}
          />
          <FormField
            label="Precio de referencia (MXN) *"
            prefix="$"
            inputMode="decimal"
            value={values.price}
            onChange={setField('price')}
            error={errors.price_cents}
          />
          <FormField
            label="Año de publicación"
            inputMode="numeric"
            value={values.publication_year}
            onChange={setField('publication_year')}
            error={errors.publication_year}
          />
        </div>

        <FormField
          label="Descripción"
          multiline
          rows={4}
          maxLength={5000}
          value={values.description}
          onChange={setField('description')}
          error={errors.description}
        />

        <div className="flex flex-wrap justify-end gap-2.5 pt-1">
          <Link
            to={BACK}
            className="inline-flex min-h-12 items-center rounded-full border-2 border-navy px-5.5 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy"
          >
            Cancelar
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 rounded-full bg-accent px-6.5 font-bold text-white hover:bg-accent-dark disabled:opacity-70"
          >
            {submitting ? 'Guardando…' : 'Guardar libro'}
          </button>
        </div>
      </form>
    </div>
  );
}
