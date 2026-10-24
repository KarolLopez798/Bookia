// Panel de administración (/admin). Versión mínima de M3 con los accesos a cada sección; M6 añade
// los contadores de solicitudes y reportes pendientes (contracts/ui-routes.md)
import {
  BooksIcon,
  ClipboardTextIcon,
  CurrencyDollarIcon,
  FlagIcon,
  StorefrontIcon,
} from '@phosphor-icons/react';
import { Link } from 'react-router';

const SECTIONS = [
  {
    to: '/admin/books',
    label: 'Libros',
    text: 'Catálogo global: altas, ediciones y bajas.',
    icon: BooksIcon,
  },
  {
    to: '/admin/stores',
    label: 'Librerías',
    text: 'Estado, propietario y retirada de establecimientos.',
    icon: StorefrontIcon,
  },
  {
    to: '/admin/applications',
    label: 'Solicitudes',
    text: 'Aprobar o rechazar cuentas de librería.',
    icon: ClipboardTextIcon,
  },
  {
    to: '/admin/prices',
    label: 'Precios',
    text: 'Revisar los precios de más de $3,000.00 que proponen las librerías.',
    icon: CurrencyDollarIcon,
  },
  {
    to: '/admin/reports',
    label: 'Reportes',
    text: 'Moderar las reseñas que reportan los lectores.',
    icon: FlagIcon,
  },
];

export function AdminDashboardPage() {
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Administración</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map(({ to, label, text, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex h-full flex-col gap-2 rounded-[20px] border border-line bg-white p-5.5 text-ink no-underline shadow-[0_2px_0_var(--color-line-strong)] hover:border-navy hover:text-ink"
            >
              <Icon weight="duotone" size={32} className="text-accent" aria-hidden="true" />
              <span className="font-display text-[22px] font-semibold">{label}</span>
              <span className="text-[15px] text-muted">{text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
