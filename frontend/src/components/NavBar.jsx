// Cabecera con la navegación de cada rol (FR-008, contracts/ui-routes.md § Navegación por rol).
// Solo enlaza rutas que ya existen; cada módulo añade las suyas.
import { BookOpenIcon, ListIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { NotificationBell } from './NotificationBell.jsx';

const COMMON_LINKS = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/categories', label: 'Categorías' },
  { to: '/books', label: 'Catálogo' },
  { to: '/rankings/top', label: 'Mejor calificados' },
  { to: '/rankings/popular', label: 'Populares' },
];

// `account`: el enlace va después de la campana (contracts/ui-routes.md § Navegación por rol)
const ROLE_LINKS = {
  user: [
    { to: '/me/favorites', label: 'Favoritos' },
    { to: '/me/reservations', label: 'Reservas' },
    { to: '/me', label: 'Perfil', end: true },
  ],
  store: [
    { to: '/store', label: 'Mi librería' },
    { to: '/account', label: 'Cuenta', account: true },
  ],
  admin: [
    { to: '/admin', label: 'Administración' },
    { to: '/account', label: 'Cuenta', account: true },
  ],
};

/** Enlaces de navegación según el rol de la sesión (null = visitante). */
export const linksFor = (role) => [...COMMON_LINKS, ...(ROLE_LINKS[role] ?? [])];

const linkClass = ({ isActive }) =>
  [
    'py-2 font-semibold text-white hover:text-white md:py-0',
    isActive
      ? 'font-bold underline decoration-peach decoration-3 underline-offset-8'
      : 'no-underline',
  ].join(' ');

const PILL = 'inline-flex min-h-11 items-center rounded-full px-4.5 font-bold no-underline';

export function NavBar() {
  const { user, status, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const links = linksFor(user?.role);

  // El menú móvil se cierra al navegar y con la tecla Esc
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => event.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  // Primero al inicio: si se vacía antes la sesión, una página protegida redirige a /login (H1)
  async function handleLogout() {
    navigate('/');
    await logout();
  }

  return (
    <header className="bg-navy">
      <div className="mx-auto flex max-w-290 flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-white no-underline hover:text-white">
          <BookOpenIcon weight="duotone" size={30} className="text-peach" aria-hidden="true" />
          <span className="font-display text-[26px] font-semibold">Bookia</span>
        </Link>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="main-menu"
          onClick={() => setMenuOpen((open) => !open)}
          className="flex size-11 items-center justify-center rounded-full text-white hover:bg-white/10 md:hidden"
        >
          {menuOpen ? (
            <XIcon weight="duotone" size={26} aria-hidden="true" />
          ) : (
            <ListIcon weight="duotone" size={26} aria-hidden="true" />
          )}
          <span className="sr-only">{menuOpen ? 'Cerrar menú' : 'Abrir menú'}</span>
        </button>

        <nav
          id="main-menu"
          aria-label="Principal"
          className={`${menuOpen ? 'flex' : 'hidden'} w-full flex-col gap-1 md:flex md:w-auto md:flex-row md:flex-wrap md:items-center md:gap-x-4.5 md:gap-y-1.5`}
        >
          {links
            .filter((link) => !link.account)
            .map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} className={linkClass}>
                {label}
              </NavLink>
            ))}
          {user && <NotificationBell />}
          {links
            .filter((link) => link.account)
            .map(({ to, label }) => (
              <NavLink key={to} to={to} className={linkClass}>
                {label}
              </NavLink>
            ))}
          {user && <span className="py-2 text-[15px] text-navy-soft md:py-0">{user.name}</span>}
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className={`${PILL} self-start border-2 border-white text-white hover:bg-white/10`}
            >
              Cerrar sesión
            </button>
          )}
          {status === 'anonymous' && (
            <>
              <NavLink
                to="/login"
                className={`${PILL} self-start bg-accent text-white hover:bg-accent-dark hover:text-white`}
              >
                Iniciar sesión
              </NavLink>
              <NavLink
                to="/register"
                className={`${PILL} self-start border-2 border-white text-white hover:bg-white/10 hover:text-white`}
              >
                Crear cuenta
              </NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
