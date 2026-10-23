// Diálogo para reportar una reseña ajena (FR-047; US7 escenarios 1 y 2). Los motivos vienen de
// GET /config y «Otro» exige una descripción. Se monta al abrirse, así que empieza siempre vacío
import { useEffect, useId, useState } from 'react';
import { getConfig } from '../services/configService.js';
import { reportReview } from '../services/reviewsService.js';
import { apiFieldErrors } from '../utils/accountForms.js';
import { MAX_REPORT_DESCRIPTION, validateReport } from '../utils/reviewForm.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { ErrorMessage } from './ErrorMessage.jsx';
import { FormField } from './FormField.jsx';

function ReasonOptions({ reasons, value, onChange, error }) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 text-sm font-bold">Motivo</legend>
      {reasons.map(({ code, label }) => (
        <label key={code} className="flex cursor-pointer items-start gap-2.5">
          <input
            type="radio"
            name={`${id}-reason`}
            value={code}
            checked={value === code}
            onChange={() => onChange(code)}
            className="mt-1 size-4.5 flex-none accent-accent"
          />
          <span>{label}</span>
        </label>
      ))}
      {error && (
        <span id={`${id}-error`} className="text-sm font-semibold text-danger-fg">
          {error}
        </span>
      )}
    </fieldset>
  );
}

/** `review`: la reseña que se reporta. `onReported()` se llama cuando la API lo confirma. */
export function ReportDialog({ review, onClose, onReported }) {
  const [reasons, setReasons] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getConfig()
      .then((config) => active && setReasons(config.report_reasons ?? []))
      .catch((configError) => active && setLoadError(configError));
    return () => {
      active = false;
    };
  }, []);

  async function handleConfirm() {
    const clientErrors = validateReport({ reason, description });
    setErrors(clientErrors);
    setError(null);
    if (Object.keys(clientErrors).length > 0) return;
    setBusy(true);
    try {
      await reportReview(review.id, { reason, description: description.trim() || undefined });
      onReported();
    } catch (reportError) {
      const byField = apiFieldErrors(reportError);
      setErrors(byField);
      if (Object.keys(byField).length === 0) setError(reportError);
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open
      title="Reportar reseña"
      confirmLabel="Enviar reporte"
      busyLabel="Enviando…"
      tone="primary"
      onConfirm={handleConfirm}
      onCancel={onClose}
      busy={busy}
      confirmDisabled={!reasons}
      error={error}
    >
      <div className="flex flex-col gap-4">
        <p className="text-[15px] text-muted">
          Reseña de {review.author.name}. La administración la revisará; nadie más verá tu reporte.
        </p>
        {loadError && <ErrorMessage>No se pudieron cargar los motivos de reporte.</ErrorMessage>}
        {!reasons && !loadError && (
          <p role="status" className="text-muted">
            Cargando los motivos…
          </p>
        )}
        {reasons && (
          <ReasonOptions
            reasons={reasons}
            value={reason}
            error={errors.reason}
            onChange={setReason}
          />
        )}
        {reason === 'other' && (
          <FormField
            label="Describe el motivo"
            multiline
            rows={3}
            maxLength={MAX_REPORT_DESCRIPTION}
            value={description}
            error={errors.description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </div>
    </ConfirmDialog>
  );
}
