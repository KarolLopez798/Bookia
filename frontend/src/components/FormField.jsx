// Campo de formulario con etiqueta y error asociado (aria-invalid y aria-describedby)
import { useId } from 'react';
import { WarningCircleIcon } from '@phosphor-icons/react';

export function FormField({ label, error, hint, className = '', ...inputProps }) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`min-h-12 rounded-[14px] border-2 px-4 text-base text-ink ${
          error ? 'border-danger bg-red-50' : 'border-field bg-white'
        }`}
        {...inputProps}
      />
      {hint && (
        <span id={hintId} className="text-sm text-muted">
          {hint}
        </span>
      )}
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
