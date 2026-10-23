// Campana de la cabecera con el número de notificaciones no leídas (FR-035). El número se anuncia
// en el nombre del enlace; la insignia visible es solo un refuerzo
import { BellIcon } from '@phosphor-icons/react';
import { NavLink } from 'react-router';
import { useNotifications } from '../hooks/useNotifications.js';

export function NotificationBell() {
  const { count } = useNotifications();
  const label = count > 0 ? `Notificaciones: ${count} sin leer` : 'Notificaciones';
  return (
    <NavLink
      to="/notifications"
      aria-label={label}
      className={({ isActive }) =>
        `relative inline-flex size-11 items-center justify-center self-start rounded-full text-white hover:bg-white/10 hover:text-white ${
          isActive ? 'bg-white/15' : ''
        }`
      }
    >
      <BellIcon weight="duotone" size={26} aria-hidden="true" />
      <span className="sr-only">Notificaciones</span>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 flex min-w-5.5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-white"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  );
}
