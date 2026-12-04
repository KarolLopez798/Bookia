// Panel de administración (/admin; FR-051, contracts/ui-routes.md): accesos a cada sección y los
// pendientes de las tres colas (solicitudes, reportes y precios). Cada contador sale del `total`
// del listado de pendientes de su cola, sin un endpoint propio
import {
  BooksIcon,
  ChartBarIcon,
  ClipboardTextIcon,
  ClockCounterClockwiseIcon,
  CurrencyDollarIcon,
  FlagIcon,
  HeartIcon,
  ListMagnifyingGlassIcon,
  StorefrontIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listReports } from '../../services/moderationService.js';
import { listPriceReviews } from '../../services/priceReviewsService.js';
import { listApplications } from '../../services/storeApplicationsService.js';

const QUEUES = {
  applications: () => listApplications({ status: 'pending' }),
  reports: () => listReports({ status: 'pending' }),
  prices: () => listPriceReviews({ status: 'pending' }),
};

const SECTIONS = [
  {
    to: '/admin/applications',
    label: 'Solicitudes',
    text: 'Aprobar o rechazar cuentas de librería.',
    icon: ClipboardTextIcon,
    queue: 'applications',
  },
  {
    to: '/admin/reports',
    label: 'Reportes',
    text: 'Moderar las reseñas que reportan los lectores.',
    icon: FlagIcon,
    queue: 'reports',
  },
  {
    to: '/admin/prices',
    label: 'Precios',
    text: 'Revisar los precios de más de $3,000.00 que proponen las librerías.',
    icon: CurrencyDollarIcon,
    queue: 'prices',
  },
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
    to: '/admin/users',
    label: 'Usuarios',
    text: 'Desactivar o reactivar cuentas y nombrar administradores.',
    icon: UsersIcon,
  },
  {
    to: '/admin/reviews',
    label: 'Reseñas',
    text: 'Promedio, lectores contados y comentarios de cada libro.',
    icon: ChartBarIcon,
  },
  {
    to: '/admin/reviews/removed',
    label: 'Reseñas eliminadas',
    text: 'Restaurar las que se eliminaron por error al moderar.',
    icon: ClockCounterClockwiseIcon,
  },
  {
    to: '/admin/popular',
    label: 'Populares',
    text: 'Libros por número de favoritos.',
    icon: HeartIcon,
  },
  {
    to: '/admin/audit',
    label: 'Registro de acciones',
    text: 'Quién hizo qué y cuándo, filtrable por tipo de objeto.',
    icon: ListMagnifyingGlassIcon,
  },
];

/** {applications, reports, prices}: número de pendientes, o null si no se pudo cargar. */
function usePendingCounts() {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let active = true;
    for (const [name, load] of Object.entries(QUEUES)) {
      load()
        .then((result) => active && setCounts((current) => ({ ...current, [name]: result.total })))
        .catch(() => active && setCounts((current) => ({ ...current, [name]: null })));
    }
    return () => {
      active = false;
    };
  }, []);
  return counts;
}

function PendingBadge({ count }) {
  if (count === undefined) return null;
  if (count === null) return <span className="text-sm text-muted">Pendientes: no disponible</span>;
  return (
    <span
      className={`self-start rounded-full px-3 py-0.5 text-sm font-bold ${
        count > 0 ? 'bg-warn-bg text-warn-fg' : 'bg-chip text-ink'
      }`}
    >
      {count === 1 ? '1 pendiente' : `${count} pendientes`}
    </span>
  );
}

export function AdminDashboardPage() {
  const counts = usePendingCounts();
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-medium">Administración</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map(({ to, label, text, icon: Icon, queue }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex h-full flex-col gap-2 rounded-md border border-line bg-white p-5.5 text-ink no-underline shadow-[0_2px_0_var(--color-line-strong)] hover:border-navy hover:text-ink"
            >
              <Icon weight="duotone" size={32} className="text-accent" aria-hidden="true" />
              <span className="font-display text-[22px] font-medium">{label}</span>
              <span className="text-[15px] text-muted">{text}</span>
              {queue && <PendingBadge count={counts[queue]} />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
