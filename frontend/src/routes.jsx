// Tabla de rutas de la SPA (specs/002-bookia-v2/contracts/ui-routes.md). Las páginas públicas más
// visitadas van en el paquete inicial; el resto se carga al entrar en su ruta (`lazy` de React
// Router), así que quien solo consulta el catálogo no descarga la librería ni la administración.
// La autorización real la aplica siempre la API: descargar el código de un panel no da acceso
import { Layout } from './components/Layout.jsx';
import { PageLoading } from './components/PageLoading.jsx';
import { RequireAdmin } from './components/RequireAdmin.jsx';
import { RequireAuth } from './components/RequireAuth.jsx';
import { RequireRole } from './components/RequireRole.jsx';
import { BookDetailPage } from './pages/BookDetailPage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

/** Ruta cuya página se carga al visitarla. `name` es la exportación del módulo. */
export const lazyPage = (load, name) => ({
  lazy: async () => ({ Component: (await load())[name] }),
});

export const routes = [
  {
    path: '/',
    element: <Layout />,
    // Mientras llega la primera página diferida al abrir la aplicación en una de sus rutas
    hydrateFallbackElement: <PageLoading />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'books', element: <CatalogPage /> },
      { path: 'books/:id', element: <BookDetailPage /> },
      {
        path: 'categories',
        ...lazyPage(() => import('./pages/CategoriesPage.jsx'), 'CategoriesPage'),
      },
      {
        path: 'rankings/popular',
        ...lazyPage(() => import('./pages/PopularPage.jsx'), 'PopularPage'),
      },
      {
        path: 'rankings/top',
        ...lazyPage(() => import('./pages/TopRatedPage.jsx'), 'TopRatedPage'),
      },
      { path: 'login', ...lazyPage(() => import('./pages/LoginPage.jsx'), 'LoginPage') },
      { path: 'register', ...lazyPage(() => import('./pages/RegisterPage.jsx'), 'RegisterPage') },
      {
        path: 'forgotPassword',
        ...lazyPage(() => import('./pages/ForgotPasswordPage.jsx'), 'ForgotPasswordPage'),
      },
      {
        path: 'resetPassword/:token',
        ...lazyPage(() => import('./pages/ResetPasswordPage.jsx'), 'ResetPasswordPage'),
      },
      {
        path: 'verifyEmail/:token',
        ...lazyPage(() => import('./pages/VerifyEmailPage.jsx'), 'VerifyEmailPage'),
      },
      {
        element: <RequireRole roles={['user']} />,
        children: [
          { path: 'me', ...lazyPage(() => import('./pages/ProfilePage.jsx'), 'ProfilePage') },
          {
            path: 'me/storeApplication',
            ...lazyPage(() => import('./pages/StoreApplicationPage.jsx'), 'StoreApplicationPage'),
          },
          {
            path: 'me/favorites',
            ...lazyPage(() => import('./pages/MyFavoritesPage.jsx'), 'MyFavoritesPage'),
          },
          {
            path: 'me/reviews',
            ...lazyPage(() => import('./pages/MyReviewsPage.jsx'), 'MyReviewsPage'),
          },
          {
            path: 'me/reservations',
            ...lazyPage(() => import('./pages/MyReservationsPage.jsx'), 'MyReservationsPage'),
          },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'notifications',
            ...lazyPage(() => import('./pages/NotificationsPage.jsx'), 'NotificationsPage'),
          },
        ],
      },
      {
        path: 'store',
        element: <RequireRole roles={['store']} />,
        children: [
          {
            index: true,
            ...lazyPage(() => import('./pages/store/StoreDashboardPage.jsx'), 'StoreDashboardPage'),
          },
          {
            path: 'inventory',
            ...lazyPage(() => import('./pages/store/StoreInventoryPage.jsx'), 'StoreInventoryPage'),
          },
          {
            path: 'inventory/propose',
            ...lazyPage(() => import('./pages/store/ProposeBookPage.jsx'), 'ProposeBookPage'),
          },
          {
            path: 'reservations',
            ...lazyPage(
              () => import('./pages/store/StoreReservationsPage.jsx'),
              'StoreReservationsPage',
            ),
          },
          {
            path: 'settings',
            ...lazyPage(() => import('./pages/store/StoreSettingsPage.jsx'), 'StoreSettingsPage'),
          },
        ],
      },
      {
        element: <RequireRole roles={['store', 'admin']} />,
        children: [
          { path: 'account', ...lazyPage(() => import('./pages/ProfilePage.jsx'), 'ProfilePage') },
        ],
      },
      {
        path: 'admin',
        element: <RequireAdmin />,
        children: [
          {
            index: true,
            ...lazyPage(() => import('./pages/admin/AdminDashboardPage.jsx'), 'AdminDashboardPage'),
          },
          {
            path: 'books',
            ...lazyPage(() => import('./pages/admin/AdminBooksPage.jsx'), 'AdminBooksPage'),
          },
          {
            path: 'books/new',
            ...lazyPage(() => import('./pages/admin/BookFormPage.jsx'), 'BookFormPage'),
          },
          {
            path: 'books/:id/edit',
            ...lazyPage(() => import('./pages/admin/BookFormPage.jsx'), 'BookFormPage'),
          },
          {
            path: 'stores',
            ...lazyPage(() => import('./pages/admin/AdminStoresPage.jsx'), 'AdminStoresPage'),
          },
          {
            path: 'users',
            ...lazyPage(() => import('./pages/admin/AdminUsersPage.jsx'), 'AdminUsersPage'),
          },
          {
            path: 'applications',
            ...lazyPage(() => import('./pages/admin/ApplicationsPage.jsx'), 'ApplicationsPage'),
          },
          {
            path: 'prices',
            ...lazyPage(() => import('./pages/admin/PriceReviewsPage.jsx'), 'PriceReviewsPage'),
          },
          {
            path: 'reports',
            ...lazyPage(() => import('./pages/admin/ReportsPage.jsx'), 'ReportsPage'),
          },
          {
            path: 'reviews/removed',
            ...lazyPage(() => import('./pages/admin/RemovedReviewsPage.jsx'), 'RemovedReviewsPage'),
          },
          {
            path: 'reviews',
            ...lazyPage(() => import('./pages/admin/ReviewStatsPage.jsx'), 'ReviewStatsPage'),
          },
          {
            path: 'popular',
            ...lazyPage(() => import('./pages/admin/AdminPopularPage.jsx'), 'AdminPopularPage'),
          },
          {
            path: 'audit',
            ...lazyPage(() => import('./pages/admin/AuditLogPage.jsx'), 'AuditLogPage'),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
