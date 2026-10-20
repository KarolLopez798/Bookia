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
  const border = error ? 'border-danger bg-red-50' : 'border-field bg-white';
  const Control = multiline ? 'textarea' : 'input';
  const control = (
    <Control
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={
        prefix
          ? 'min-w-0 flex-1 bg-transparent text-base text-ink outline-none'
          : `rounded-[14px] border-2 px-4 text-base text-ink ${multiline ? 'resize-y py-3' : 'min-h-12'} ${border}`
      }
      {...inputProps}
    />
  );

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {prefix ? (
        <span
          className={`flex min-h-12 items-center gap-1.5 rounded-[14px] border-2 px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent ${border}`}
        >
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
