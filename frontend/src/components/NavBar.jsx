// Cabecera azul con la navegación del visitante o del administrador (diseño D aprobado)
import { BookOpenIcon } from '@phosphor-icons/react';
import { Link, NavLink, useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';

const linkClass = ({ isActive }) =>
  [
    'font-semibold text-white hover:text-white',
    isActive
      ? 'font-bold underline decoration-peach decoration-3 underline-offset-8'
      : 'no-underline',
  ].join(' ');

export function NavBar() {
  const { user, status, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="bg-navy">
      <div className="mx-auto flex max-w-290 flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 text-white no-underline hover:text-white">
          <BookOpenIcon weight="duotone" size={30} className="text-peach" aria-hidden="true" />
          <span className="font-display text-[26px] font-semibold">Bookia</span>
        </Link>

        <nav aria-label="Principal" className="flex flex-wrap items-center gap-x-4.5 gap-y-1.5">
          <NavLink to="/" end className={linkClass}>
            Catálogo
          </NavLink>
          {isAdmin && (
            <>
              <NavLink to="/admin/books" className={linkClass}>
                Libros
              </NavLink>
              <NavLink to="/admin/stores" className={linkClass}>
                Establecimientos
              </NavLink>
            </>
          )}
          {user && <span className="text-[15px] text-navy-soft">{user.name}</span>}
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-11 rounded-full border-2 border-white px-4.5 font-bold text-white hover:bg-white/10"
            >
              Cerrar sesión
            </button>
          )}
          {status === 'anonymous' && (
            <NavLink
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-bold text-white no-underline hover:bg-accent-dark hover:text-white"
            >
              Iniciar sesión
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
