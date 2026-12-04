// Estructura común de todas las páginas: cabecera, contenido de la ruta y pie. El contador de
// notificaciones (M4) vive aquí porque necesita el router para refrescarse al navegar.
// Mientras se descarga una página diferida (rutas `lazy`), la anterior sigue a la vista con
// aria-busy y una región role=status lo anuncia; siempre existe, porque solo se anuncian los
// cambios de una región que ya estaba
import { Outlet, useNavigation } from 'react-router';
import { NotificationsProvider } from '../context/NotificationsContext.jsx';
import { EmailVerificationBanner } from './EmailVerificationNotice.jsx';
import { Footer } from './Footer.jsx';
import { NavBar } from './NavBar.jsx';

export function Layout() {
  const loading = useNavigation().state === 'loading';
  return (
    <NotificationsProvider>
      <div className="flex min-h-screen flex-col">
        <NavBar />
        <EmailVerificationBanner />
        <p role="status" className="sr-only">
          {loading ? 'Cargando la página…' : ''}
        </p>
        <main className="flex-1" aria-busy={loading || undefined}>
          <Outlet />
        </main>
        <Footer />
      </div>
    </NotificationsProvider>
  );
}
