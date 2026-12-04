// Solicitud de cuenta de librería del lector (FR-019, US3 escenarios 1 a 3): formulario y estado
// de sus solicitudes, con el motivo si se rechazó. Solo puede tener una pendiente a la vez
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftIcon, CheckCircleIcon, HourglassIcon, XCircleIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import {
  EmailVerificationNotice,
  needsVerification,
} from '../components/EmailVerificationNotice.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { CheckAddressLink } from '../components/MapLinks.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { createApplication, listMyApplications } from '../services/storeApplicationsService.js';
import { apiFieldErrors } from '../utils/accountForms.js';
import { formatDateTime } from '../utils/formatDate.js';
import {
  applicationFormToInput,
  emptyApplicationForm,
  validateApplicationForm,
} from '../utils/storeForm.js';

const CARD = 'flex flex-col gap-4 rounded-md border border-line bg-white p-6 sm:p-7';

const STATUS = {
  pending: { label: 'Pendiente de revisión', icon: HourglassIcon, tone: 'bg-warn-bg text-warn-fg' },
  approved: { label: 'Aprobada', icon: CheckCircleIcon, tone: 'bg-ok-bg text-ok-fg' },
  rejected: { label: 'Rechazada', icon: XCircleIcon, tone: 'bg-danger-bg text-danger-fg' },
};

function ApplicationStatus({ application }) {
  const { label, icon: Icon, tone } = STATUS[application.status];
  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-line px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-xl font-medium">{application.store_name}</span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${tone}`}
        >
          <Icon weight="duotone" size={18} aria-hidden="true" />
          {label}
        </span>
      </div>
      <span className="text-sm text-muted">
        Enviada el {formatDateTime(application.created_at)}
      </span>
      {application.status === 'rejected' && application.rejection_reason && (
        <p className="text-[15px]">
          <strong>Motivo:</strong> {application.rejection_reason}
        </p>
      )}
    </li>
  );
}

function ApplicationForm({ onSent }) {
  const [values, setValues] = useState(emptyApplicationForm());
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [sending, setSending] = useState(false);
  const setField = (field) => (event) => setValues({ ...values, [field]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validateApplicationForm(values);
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;
    setSending(true);
    try {
      await createApplication(applicationFormToInput(values));
      onSent();
    } catch (sendError) {
      setErrors(apiFieldErrors(sendError));
      setFormError(sendError);
      setSending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={CARD} aria-labelledby="apply-title">
      <h2 id="apply-title" className="font-display text-2xl font-medium">
        Datos del establecimiento
      </h2>
      <p className="text-[15px] text-muted">
        La administración revisará tu solicitud. Si la aprueba, tu cuenta pasará a ser de librería y
        podrás gestionar tu inventario. Los campos con * son obligatorios.
      </p>
      {formError && <ErrorMessage>{formError.message}</ErrorMessage>}
      <FormField
        label="Nombre de la librería *"
        maxLength={150}
        value={values.store_name}
        onChange={setField('store_name')}
        error={errors.store_name}
      />
      <FormField
        label="Dirección *"
        hint="Incluye la colonia y la ciudad."
        maxLength={300}
        value={values.address}
        onChange={setField('address')}
        error={errors.address}
      />
      <CheckAddressLink address={values.address} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          label="Horario *"
          hint="Por ejemplo: L–V 9:00–19:00"
          maxLength={300}
          value={values.opening_hours}
          onChange={setField('opening_hours')}
          error={errors.opening_hours}
        />
        <FormField
          label="Teléfono *"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          value={values.phone}
          onChange={setField('phone')}
          error={errors.phone}
        />
      </div>
      <FormField
        label="Presentación"
        hint="Opcional. Cuéntanos sobre tu librería."
        multiline
        rows={3}
        maxLength={1000}
        value={values.message}
        onChange={setField('message')}
        error={errors.message}
      />
      <button type="submit" disabled={sending} className="btn btn-primary self-start">
        {sending ? 'Enviando…' : 'Enviar solicitud'}
      </button>
    </form>
  );
}

export function StoreApplicationPage() {
  const { user } = useAuth();
  const [applications, setApplications] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    listMyApplications().then(setApplications).catch(setError);
  }, []);
  useEffect(load, [load]);

  const hasPending = applications?.some((application) => application.status === 'pending');

  return (
    <div className="mx-auto flex max-w-205 flex-col gap-6 px-4 pt-8 pb-16 sm:px-6">
      <Link to="/me" className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a mi perfil
      </Link>
      <h1 className="font-display text-[34px] leading-tight font-medium sm:text-[40px]">
        Solicitar cuenta de librería
      </h1>

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={load} className="font-bold underline">
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : !applications ? (
        <p role="status" className="text-muted">
          Cargando tus solicitudes…
        </p>
      ) : (
        <>
          {applications.length > 0 && (
            <section aria-labelledby="mine-title" className={CARD}>
              <h2 id="mine-title" className="font-display text-2xl font-medium">
                Mis solicitudes
              </h2>
              <ul className="flex flex-col gap-3">
                {applications.map((application) => (
                  <ApplicationStatus key={application.id} application={application} />
                ))}
              </ul>
            </section>
          )}
          {hasPending ? (
            <p className="text-[15px] text-muted">
              Tienes una solicitud pendiente. Podrás enviar otra si se rechaza.
            </p>
          ) : needsVerification(user) ? (
            <EmailVerificationNotice action="solicitar una cuenta de librería" />
          ) : (
            <ApplicationForm onSent={load} />
          )}
        </>
      )}
    </div>
  );
}
