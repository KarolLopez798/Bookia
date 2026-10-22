// Restringe una rama de rutas a ciertos roles; la autorización real la aplica la API (FR-002)
import { Outlet } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { ForbiddenPage } from '../pages/ForbiddenPage.jsx';
import { RequireAuth } from './RequireAuth.jsx';

function RoleGate({ roles }) {
  const { user } = useAuth();
  return roles.includes(user.role) ? <Outlet /> : <ForbiddenPage />;
}

/** `roles`: lista de roles permitidos ('user', 'store' o 'admin'). */
export function RequireRole({ roles }) {
  return (
    <RequireAuth>
      <RoleGate roles={roles} />
    </RequireAuth>
  );
}
