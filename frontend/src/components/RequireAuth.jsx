// Exige una sesión en la interfaz; la autorización real la aplica siempre la API (FR-002)
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';

export function SessionCheck() {
  return (
    <p role="status" className="mx-auto max-w-290 px-6 py-10 text-muted">
      Comprobando la sesión…
    </p>
  );
}

/** Sin sesión, redirige a /login?next=<ruta actual>. Con `children`, los muestra en lugar del Outlet. */
export function RequireAuth({ children }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <SessionCheck />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return children ?? <Outlet />;
}
