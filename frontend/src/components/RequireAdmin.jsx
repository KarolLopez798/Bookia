// Protege las rutas /admin en la interfaz; la autorización real la aplica la API (FR-007)
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { ForbiddenPage } from '../pages/ForbiddenPage.jsx';

export function RequireAdmin() {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <p role="status" className="mx-auto max-w-290 px-6 py-10 text-muted">
        Comprobando la sesión…
      </p>
    );
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (user.role !== 'admin') return <ForbiddenPage />;
  return <Outlet />;
}
