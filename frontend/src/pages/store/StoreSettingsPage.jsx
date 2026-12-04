// Ajustes de la librería (/store/settings): horario, teléfono y plazo de recogida (FR-023).
// El nombre y la dirección vienen de la solicitud aprobada y solo los ve
import { useState } from 'react';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { MapLinks } from '../../components/MapLinks.jsx';
import { StoreSuspendedNotice } from '../../components/StoreSuspendedNotice.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useMyStore } from '../../hooks/useMyStore.js';
import { useToast } from '../../hooks/useToast.js';
import { updateMyStore } from '../../services/myStoreService.js';
import { apiFieldErrors } from '../../utils/accountForms.js';
import {
  MAX_PICKUP_DAYS,
  MIN_PICKUP_DAYS,
  parseSettingsForm,
  settingsToForm,
} from '../../utils/storeForm.js';

function SettingsForm({ store, disabled, onSaved }) {
  const [values, setValues] = useState(settingsToForm(store));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues({ ...values, [field]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    const { errors: clientErrors, input } = parseSettingsForm(values);
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;
    setSaving(true);
    try {
      onSaved(await updateMyStore(input));
    } catch (saveError) {
      setErrors(apiFieldErrors(saveError));
      setFormError(saveError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-5 rounded-md border border-line bg-white p-6 sm:p-7"
    >
      {formError && <ErrorMessage>{formError.message}</ErrorMessage>}
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
        <dt className="font-bold">Nombre</dt>
        <dd>{store.name}</dd>
        <dt className="font-bold">Dirección</dt>
        <dd className="flex flex-col gap-1">
          {store.address}
          <MapLinks address={store.address} storeName={store.name} />
        </dd>
      </dl>
      <fieldset disabled={disabled} className="flex flex-col gap-5">
        <FormField
          label="Horario *"
          maxLength={300}
          value={values.opening_hours}
          onChange={setField('opening_hours')}
          error={errors.opening_hours}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Teléfono *"
            type="tel"
            maxLength={30}
            value={values.phone}
            onChange={setField('phone')}
            error={errors.phone}
          />
          <FormField
            label="Plazo de recogida (días) *"
            hint={`Entre ${MIN_PICKUP_DAYS} y ${MAX_PICKUP_DAYS}. Se aplica a las reservas que aceptes a partir de ahora.`}
            inputMode="numeric"
            value={values.pickup_window_days}
            onChange={setField('pickup_window_days')}
            error={errors.pickup_window_days}
          />
        </div>
        <button type="submit" disabled={saving} className="btn btn-primary self-start">
          {saving ? 'Guardando…' : 'Guardar ajustes'}
        </button>
      </fieldset>
    </form>
  );
}

export function StoreSettingsPage() {
  const { store, error, reload, setStore, suspended } = useMyStore();
  const toast = useToast();

  return (
    <div className="mx-auto flex max-w-205 flex-col gap-5 px-4 pt-8 pb-16 sm:px-6">
      <Link to="/store" className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a mi librería
      </Link>
      <h1 className="font-display text-[34px] leading-tight font-medium sm:text-[40px]">
        Ajustes de la librería
      </h1>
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
      ) : !store ? (
        <p role="status" className="text-muted">
          Cargando…
        </p>
      ) : (
        <>
          {suspended && <StoreSuspendedNotice reason={store.suspension_reason} />}
          <SettingsForm
            store={store}
            disabled={suspended}
            onSaved={(saved) => {
              setStore(saved);
              toast.show('Ajustes guardados');
            }}
          />
        </>
      )}
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
