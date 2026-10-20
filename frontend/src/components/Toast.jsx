// Aviso breve de confirmación ("Libro guardado"), anunciado a los lectores de pantalla
import { CheckCircleIcon, XIcon } from '@phosphor-icons/react';

export function Toast({ message, onDismiss }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
    >
      {message && (
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-navy py-2 pr-2 pl-4.5 font-semibold text-white shadow-[0_8px_20px_rgba(15,23,42,0.18)]">
          <CheckCircleIcon
            weight="duotone"
            size={20}
            className="text-green-300"
            aria-hidden="true"
          />
          {message}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar aviso"
            className="flex size-9 items-center justify-center rounded-full hover:bg-white/10"
          >
            <XIcon weight="duotone" size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
