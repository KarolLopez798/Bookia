// Ficha local de una oferta (FR-021): descripción local, notas de la edición y estado del
// ejemplar. Solo afecta a esta librería; la ficha global del libro no cambia
import { useEffect, useId, useState } from 'react';
import { updateMyBook } from '../services/myStoreService.js';
import { apiFieldErrors } from '../utils/bookForm.js';
import {
  ITEM_CONDITION_LABELS,
  localDetailsToForm,
  parseLocalDetails,
} from '../utils/storeForm.js';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { FormField } from './FormField.jsx';

export function LocalDetailsDialog({ item, onClose, onSaved }) {
  const conditionId = useId();
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setValues(item ? localDetailsToForm(item) : null);
    setErrors({});
    setSaveError(null);
  }, [item]);

  async function save() {
    const { errors: inputErrors, input } = parseLocalDetails(values);
    setErrors(inputErrors);
    if (Object.keys(inputErrors).length > 0) return;
    setBusy(true);
    setSaveError(null);
    try {
      onSaved(await updateMyBook(item.book_id, input));
    } catch (error) {
      setErrors(apiFieldErrors(error));
      setSaveError(error);
    } finally {
      setBusy(false);
    }
  }

  const setField = (field) => (event) => setValues({ ...values, [field]: event.target.value });

  return (
    <ConfirmDialog
      open={Boolean(item && values)}
      title={item ? `Ficha local de «${item.title}»` : ''}
      confirmLabel="Guardar ficha"
      busyLabel="Guardando…"
      tone="primary"
      onConfirm={save}
      onCancel={onClose}
      busy={busy}
      error={saveError}
    >
      {values && (
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-muted">
            Solo la ve quien consulte tu oferta; la ficha general del libro no cambia.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={conditionId} className="text-sm font-bold">
              Estado del ejemplar
            </label>
            <select
              id={conditionId}
              value={values.item_condition}
              onChange={setField('item_condition')}
              className="min-h-12 rounded-[14px] border-2 border-field bg-white px-3 text-base text-ink"
            >
              {Object.entries(ITEM_CONDITION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <FormField
            label="Notas de la edición"
            hint="Por ejemplo: Tapa dura, 2019"
            maxLength={300}
            value={values.edition_notes}
            onChange={setField('edition_notes')}
            error={errors.edition_notes}
          />
          <FormField
            label="Descripción local"
            multiline
            rows={4}
            maxLength={2000}
            value={values.local_description}
            onChange={setField('local_description')}
            error={errors.local_description}
          />
        </div>
      )}
    </ConfirmDialog>
  );
}
