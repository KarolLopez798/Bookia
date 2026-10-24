// Tabla de rutas de la SPA (specs/002-bookia-v2/contracts/ui-routes.md; crece en cada módulo)
import { Layout } from './components/Layout.jsx';
import { RequireAdmin } from './components/RequireAdmin.jsx';
import { RequireAuth } from './components/RequireAuth.jsx';
import { RequireRole } from './components/RequireRole.jsx';
import { BookDetailPage } from './pages/BookDetailPage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { CategoriesPage } from './pages/CategoriesPage.jsx';
import { PopularPage } from './pages/PopularPage.jsx';
import { TopRatedPage } from './pages/TopRatedPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { MyFavoritesPage } from './pages/MyFavoritesPage.jsx';
import { MyReviewsPage } from './pages/MyReviewsPage.jsx';
import { MyReservationsPage } from './pages/MyReservationsPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { StoreApplicationPage } from './pages/StoreApplicationPage.jsx';
import { AdminBooksPage } from './pages/admin/AdminBooksPage.jsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.jsx';
import { AdminStoresPage } from './pages/admin/AdminStoresPage.jsx';
import { ApplicationsPage } from './pages/admin/ApplicationsPage.jsx';
import { BookFormPage } from './pages/admin/BookFormPage.jsx';
import { PriceReviewsPage } from './pages/admin/PriceReviewsPage.jsx';
import { ReportsPage } from './pages/admin/ReportsPage.jsx';
import { ReviewStatsPage } from './pages/admin/ReviewStatsPage.jsx';
import { AdminPopularPage } from './pages/admin/AdminPopularPage.jsx';
import { AuditLogPage } from './pages/admin/AuditLogPage.jsx';
import { ProposeBookPage } from './pages/store/ProposeBookPage.jsx';
import { StoreDashboardPage } from './pages/store/StoreDashboardPage.jsx';
import { StoreInventoryPage } from './pages/store/StoreInventoryPage.jsx';
import { StoreReservationsPage } from './pages/store/StoreReservationsPage.jsx';
import { StoreSettingsPage } from './pages/store/StoreSettingsPage.jsx';

export const routes = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'books', element: <CatalogPage /> },
      { path: 'categories', element: <CategoriesPage /> },
      { path: 'rankings/popular', element: <PopularPage /> },
      { path: 'rankings/top', element: <TopRatedPage /> },
      { path: 'books/:id', element: <BookDetailPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      {
        element: <RequireRole roles={['user']} />,
        children: [
          { path: 'me', element: <ProfilePage /> },
          { path: 'me/storeApplication', element: <StoreApplicationPage /> },
          { path: 'me/favorites', element: <MyFavoritesPage /> },
          { path: 'me/reviews', element: <MyReviewsPage /> },
          { path: 'me/reservations', element: <MyReservationsPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [{ path: 'notifications', element: <NotificationsPage /> }],
      },
      {
        path: 'store',
        element: <RequireRole roles={['store']} />,
        children: [
          { index: true, element: <StoreDashboardPage /> },
          { path: 'inventory', element: <StoreInventoryPage /> },
          { path: 'inventory/propose', element: <ProposeBookPage /> },
          { path: 'reservations', element: <StoreReservationsPage /> },
          { path: 'settings', element: <StoreSettingsPage /> },
        ],
      },
      {
        element: <RequireRole roles={['store', 'admin']} />,
        children: [{ path: 'account', element: <ProfilePage /> }],
      },
      {
        path: 'admin',
        element: <RequireAdmin />,
        children: [
          { index: true, element: <AdminDashboardPage /> },
          { path: 'books', element: <AdminBooksPage /> },
          { path: 'books/new', element: <BookFormPage /> },
          { path: 'books/:id/edit', element: <BookFormPage /> },
          { path: 'stores', element: <AdminStoresPage /> },
          { path: 'applications', element: <ApplicationsPage /> },
          { path: 'prices', element: <PriceReviewsPage /> },
          { path: 'reports', element: <ReportsPage /> },
          { path: 'reviews', element: <ReviewStatsPage /> },
          { path: 'popular', element: <AdminPopularPage /> },
          { path: 'audit', element: <AuditLogPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
