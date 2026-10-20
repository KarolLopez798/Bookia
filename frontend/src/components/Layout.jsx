// Estructura común de todas las páginas: cabecera y contenido de la ruta
import { Outlet } from 'react-router';
import { NavBar } from './NavBar.jsx';

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <NavBar />
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}
