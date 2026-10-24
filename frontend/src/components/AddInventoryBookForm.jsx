// Alta de un libro del catálogo en el inventario de la librería (FR-021): libro, stock y precio
// de la tienda (obligatorio). `initialBook` llega preseleccionado desde «Proponer un libro»
import { useEffect, useState } from 'react';
import { addMyBook } from '../services/myStoreService.js';
import { listBooks } from '../services/booksService.js';
import { apiFieldErrors } from '../utils/bookForm.js';
import { PRICE_REVIEW_NOTICE } from '../utils/priceInput.js';
import { parseInventoryInput } from '../utils/storeForm.js';
import { authorNames } from './BookCard.jsx';
import { EntityPicker } from './EntityPicker.jsx';
import { FormField } from './FormField.jsx';

/** Cada libro se muestra en el selector como "Título · Autores". */
export const toBookOption = (book) => ({
  id: book.id,
  name: `${book.title} · ${authorNames(book.authors)}`,
});

const searchBooks = ({ q }) =>
  listBooks({ q }).then((page) => ({ ...page, items: page.items.map(toBookOption) }));

const emptyForm = (book = null) => ({ book, stock: '', price: '' });

export function AddInventoryBookForm({ initialBook, onAdded }) {
  const [form, setForm] = useState(emptyForm(initialBook));
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // El libro preseleccionado puede llegar después de montar (se carga por su id)
  useEffect(() => {
    if (initialBook) setForm((current) => ({ ...current, book: initialBook }));
  }, [initialBook]);

  async function handleSubmit(event) {
    event.preventDefault();
    const { errors: inputErrors, input } = parseInventoryInput(form);
    if (!form.book) inputErrors.book_id = 'Elige un libro';
    setErrors(inputErrors);
    if (Object.keys(inputErrors).length > 0) return;

    setSubmitting(true);
    try {
      const created = await addMyBook({ book_id: form.book.id, ...input });
      setForm(emptyForm());
      onAdded(created);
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
      <p className="-mt-2 flex-[1_1_100%] text-sm text-muted">{PRICE_REVIEW_NOTICE}</p>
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
        label="Precio de la tienda *"
        prefix="$"
        inputMode="decimal"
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
