// Alta y edición de establecimientos (historia 3; FR-018): nombre, dirección, horario y teléfono
import { useState } from 'react';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { useStore } from '../../hooks/useStore.js';
import { createStore, updateStore } from '../../services/storesService.js';
import { apiFieldErrors } from '../../utils/bookForm.js';
import {
  emptyStoreForm,
  storeFormToInput,
  storeToForm,
  validateStoreForm,
} from '../../utils/storeForm.js';
import { NotFoundPage } from '../NotFoundPage.jsx';

const BACK = '/admin/stores';

export function StoreFormPage() {
  const { id } = useParams();
  return id ? <EditStore id={id} /> : <StoreForm initialValues={emptyStoreForm()} />;
}

function EditStore({ id }) {
  const { store, error, notFound, reload } = useStore(id);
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
  if (!store) {
    return (
      <p role="status" className="mx-auto max-w-205 px-4 py-9 text-muted sm:px-6">
        Cargando el establecimiento…
      </p>
    );
  }
  return <StoreForm storeId={id} initialValues={storeToForm(store)} />;
}

function StoreForm({ storeId, initialValues }) {
  const isEdit = Boolean(storeId);
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const field = (name) => ({
    value: values[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
    error: errors[name],
  });

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validateStoreForm(values);
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      const input = storeFormToInput(values, { isEdit });
      await (isEdit ? updateStore(storeId, input) : createStore(input));
      navigate(BACK, { state: { toast: 'Establecimiento guardado' } });
    } catch (saveError) {
      setErrors(apiFieldErrors(saveError));
      setFormError(saveError);
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-205 flex-col gap-5 px-4 pt-8 pb-16 sm:px-6">
      <Link to={BACK} className="flex items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a establecimientos
      </Link>
      <h1 className="font-display text-[40px] leading-tight font-semibold">
        {isEdit ? 'Editar establecimiento' : 'Nuevo establecimiento'}
      </h1>
      <p className="text-sm text-muted">Los campos con * son obligatorios.</p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col gap-5 rounded-3xl border border-line bg-white p-5 sm:p-7"
      >
        {formError && <ErrorMessage>{formError.message}</ErrorMessage>}
        <FormField label="Nombre *" maxLength={150} {...field('name')} />
        <FormField label="Dirección *" maxLength={300} {...field('address')} />
        <FormField
          label="Horario *"
          maxLength={300}
          hint="Texto libre, tal como se mostrará al público."
          {...field('opening_hours')}
        />
        <FormField label="Teléfono" type="tel" maxLength={30} {...field('phone')} />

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
            {submitting ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Guardar establecimiento'}
          </button>
        </div>
      </form>
    </div>
  );
}
