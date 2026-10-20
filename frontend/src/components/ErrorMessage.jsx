// Aviso de error general (por ejemplo, el error.message de la API)
import { WarningCircleIcon } from '@phosphor-icons/react';

export function ErrorMessage({ children, action }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-danger-bg px-4 py-3 text-danger-fg"
    >
      <span className="flex items-start gap-2.5">
        <WarningCircleIcon
          weight="duotone"
          size={20}
          className="mt-0.5 flex-none"
          aria-hidden="true"
        />
        <span>{children}</span>
      </span>
      {action}
    </div>
  );
}
