// Formulario de reseña (FR-041 y FR-044): calificación de 1 a 5 y comentario de hasta 2000
// caracteres. Sirve para publicar (en la ficha) y para editar (en «Mis reseñas»)
import { useState } from 'react';
import { apiFieldErrors } from '../utils/accountForms.js';
import { MAX_COMMENT_LENGTH, validateReview } from '../utils/reviewForm.js';
import { ErrorMessage } from './ErrorMessage.jsx';
import { FormField } from './FormField.jsx';
import { RatingInput } from './RatingStars.jsx';

const SUBMIT =
  'min-h-11.5 rounded-full bg-accent px-6 font-bold text-white hover:bg-accent-dark disabled:opacity-70';
const CANCEL =
  'min-h-11.5 rounded-full border-2 border-navy bg-white px-5 font-bold text-navy hover:bg-navy/5';

/**
 * `onSubmit({rating, comment})` devuelve una promesa; si falla, se muestran sus errores.
 * Con `resetOnSuccess` el formulario se vacía tras enviarse (publicar otra reseña).
 */
export function ReviewForm({
  title,
  initial,
  submitLabel,
  busyLabel = 'Guardando…',
  onSubmit,
  onCancel,
  resetOnSuccess = false,
}) {
  const empty = { rating: initial?.rating ?? 0, comment: initial?.comment ?? '' };
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validateReview(values);
    setErrors(clientErrors);
    setFormError(null);
    if (Object.keys(clientErrors).length > 0) return;
    setSaving(true);
    try {
      await onSubmit({ rating: values.rating, comment: values.comment.trim() });
      if (resetOnSuccess) setValues({ rating: 0, comment: '' });
    } catch (submitError) {
      const byField = apiFieldErrors(submitError);
      setErrors(byField);
      if (Object.keys(byField).length === 0) setFormError(submitError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={title}
      className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-5 sm:p-6"
    >
      {title && <h3 className="font-display text-xl font-semibold">{title}</h3>}
      {formError && <ErrorMessage>{formError.message}</ErrorMessage>}
      <RatingInput
        value={values.rating}
        error={errors.rating}
        onChange={(rating) => setValues((current) => ({ ...current, rating }))}
      />
      <FormField
        label="Comentario"
        multiline
        rows={4}
        maxLength={MAX_COMMENT_LENGTH}
        value={values.comment}
        error={errors.comment}
        hint={`${values.comment.length} de ${MAX_COMMENT_LENGTH} caracteres`}
        onChange={(event) => {
          const comment = event.target.value;
          setValues((current) => ({ ...current, comment }));
        }}
      />
      <div className="flex flex-wrap gap-2.5">
        <button type="submit" disabled={saving} className={SUBMIT}>
          {saving ? busyLabel : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={saving} className={CANCEL}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
