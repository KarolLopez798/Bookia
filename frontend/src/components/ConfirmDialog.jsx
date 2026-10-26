// Diálogo modal de confirmación (FR-017 y FR-021): foco atrapado, cierre con Esc y el foco
// vuelve al elemento que lo abrió, o al encabezado de la página si ese elemento desaparece (H3)
import { useEffect, useId, useRef } from 'react';
import { restoreFocus } from '../utils/focus.js';
import { ErrorMessage } from './ErrorMessage.jsx';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// danger para bajas y rechazos; primary para confirmar algo que no destruye datos
const TONES = {
  danger: 'bg-danger hover:bg-red-800',
  primary: 'bg-accent hover:bg-accent-dark',
};

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busyLabel = 'Eliminando…',
  onConfirm,
  onCancel,
  busy = false,
  confirmDisabled = false,
  error = null,
  tone = 'danger',
}) {
  const titleId = useId();
  const bodyId = useId();
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    cancelRef.current?.focus();
    return () => restoreFocus(previous);
  }, [open]);

  if (!open) return null;

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !busy) {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 px-4 pt-[18vh]">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        onKeyDown={handleKeyDown}
        className="flex max-h-[78vh] w-full max-w-115 flex-col gap-3.5 overflow-y-auto rounded-3xl bg-white p-7 shadow-[0_20px_40px_rgba(15,23,42,0.25)]"
      >
        <h2 id={titleId} className="font-display text-[26px] leading-tight font-semibold">
          {title}
        </h2>
        <div id={bodyId}>{children}</div>
        {error && <ErrorMessage>{error.message}</ErrorMessage>}
        <div className="mt-1.5 flex flex-wrap justify-end gap-2.5">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-11.5 rounded-full border-2 border-navy bg-white px-5 font-bold text-navy hover:bg-navy/5 disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={`min-h-11.5 rounded-full px-5 font-bold text-white disabled:opacity-60 ${TONES[tone]}`}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
