// Campana de la cabecera, junto al perfil (FR-035, T106): muestra el número de notificaciones no
// leídas y despliega el panel de notificaciones en la misma página. El número se anuncia en el
// nombre del botón; la insignia visible es solo un refuerzo. Se cierra con Esc, con un clic fuera
// y al navegar. El panel se alinea con el lado de la pantalla en el que está la campana, que
// cambia según cómo se reparte la cabecera (menú móvil, cabecera en dos líneas o en una)
import { BellIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useNotifications } from '../hooks/useNotifications.js';
import { NotificationsPanel } from './NotificationsPanel.jsx';

export function NotificationBell() {
  const { count } = useNotifications();
  const { pathname } = useLocation();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [align, setAlign] = useState('right');
  const containerRef = useRef(null);
  const buttonRef = useRef(null);

  const close = useCallback(({ restoreFocus = true } = {}) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    const onPointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) close({ restoreFocus: false });
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, close]);

  const label = count > 0 ? `Notificaciones: ${count} sin leer` : 'Notificaciones';
  return (
    <div ref={containerRef} className="relative self-start">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          const rect = buttonRef.current.getBoundingClientRect();
          setAlign(rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right');
          setOpen((current) => !current);
        }}
        className={`relative inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/10 ${
          open ? 'bg-white/15' : ''
        }`}
      >
        <BellIcon weight="duotone" size={26} aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex min-w-5.5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-white"
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && <NotificationsPanel id={panelId} align={align} onClose={close} />}
    </div>
  );
}
