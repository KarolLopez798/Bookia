// Estructura común de todas las páginas: cabecera y contenido de la ruta. El contador de
// notificaciones (M4) vive aquí porque necesita el router para refrescarse al navegar
import { Outlet } from 'react-router';
import { NotificationsProvider } from '../context/NotificationsContext.jsx';
import { NavBar } from './NavBar.jsx';

export function Layout() {
  return (
    <NotificationsProvider>
      <div className="flex min-h-screen flex-col">
        <NavBar />
        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </NotificationsProvider>
  );
}
