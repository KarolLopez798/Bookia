// Campo de formulario con etiqueta y error asociado (aria-invalid y aria-describedby).
// prefix muestra un texto fijo delante (por ejemplo, "$"); multiline usa un textarea.
import { useId } from 'react';
import { WarningCircleIcon } from '@phosphor-icons/react';

export function FormField({
  label,
  error,
  hint,
  prefix,
  multiline = false,
  className = '',
  ...inputProps
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;
  const Control = multiline ? 'textarea' : 'input';
  const control = (
    <Control
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={
        prefix
          ? 'min-w-0 flex-1 bg-transparent text-base text-ink outline-none'
          : `field ${multiline ? 'resize-y' : ''}`
      }
      {...inputProps}
    />
  );

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {prefix ? (
        <span className={`field gap-1.5 ${error ? 'field-invalid' : ''}`}>
          <span aria-hidden="true" className="text-muted">
            {prefix}
          </span>
          {control}
        </span>
      ) : (
        control
      )}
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
