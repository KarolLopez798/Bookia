// Protege las rutas /admin en la interfaz; la autorización real la aplica la API (FR-002)
import { RequireRole } from './RequireRole.jsx';

const ADMIN_ONLY = ['admin'];

export function RequireAdmin() {
  return <RequireRole roles={ADMIN_ONLY} />;
}
