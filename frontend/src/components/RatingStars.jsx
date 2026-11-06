// Estrellas de calificación (FR-041): lectura (una imagen con su texto) y entrada accesible como
// grupo de opciones nativas, que se maneja con las flechas del teclado
import { StarIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { RATING_VALUES } from '../utils/reviewForm.js';

const starsLabel = (value) => (value === 1 ? '1 estrella' : `${value} estrellas`);

/** Calificación de solo lectura: «4 de 5 estrellas». */
export function RatingStars({ value, size = 18 }) {
  return (
    <span role="img" aria-label={`${value} de 5 estrellas`} className="flex items-center gap-0.5">
      {RATING_VALUES.map((star) => (
        <StarIcon
          key={star}
          weight={star <= value ? 'fill' : 'duotone'}
          size={size}
          className={star <= value ? 'text-accent' : 'text-field'}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

/** Selector de 1 a 5 estrellas con role="radiogroup". `value` 0 = sin elegir. */
export function RatingInput({ value, onChange, error, label = 'Calificación' }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-semibold">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        className="flex flex-wrap gap-1"
      >
        {RATING_VALUES.map((star) => (
          <label
            key={star}
            className="cursor-pointer rounded-lg p-1 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-(--focus-ring)"
          >
            <input
              type="radio"
              name={`${id}-rating`}
              value={star}
              checked={value === star}
              onChange={() => onChange(star)}
              className="sr-only"
            />
            <StarIcon
              weight={star <= value ? 'fill' : 'duotone'}
              size={32}
              className={star <= value ? 'text-accent' : 'text-field'}
              aria-hidden="true"
            />
            <span className="sr-only">{starsLabel(star)}</span>
          </label>
        ))}
      </div>
      {error && (
        <span
          id={errorId}
          className="flex items-center gap-1.5 text-sm font-semibold text-danger-fg"
        >
          <WarningCircleIcon weight="duotone" size={18} aria-hidden="true" />
          {error}
        </span>
      )}
    </div>
  );
}
