// Tabla de rutas de la SPA (specs/002-bookia-v2/contracts/ui-routes.md; crece en cada módulo)
import { Layout } from './components/Layout.jsx';
import { RequireAdmin } from './components/RequireAdmin.jsx';
import { RequireRole } from './components/RequireRole.jsx';
import { BookDetailPage } from './pages/BookDetailPage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { CategoriesPage } from './pages/CategoriesPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { AdminBooksPage } from './pages/admin/AdminBooksPage.jsx';
import { AdminStoresPage } from './pages/admin/AdminStoresPage.jsx';
import { BookFormPage } from './pages/admin/BookFormPage.jsx';
import { StoreFormPage } from './pages/admin/StoreFormPage.jsx';
import { StoreInventoryPage } from './pages/admin/StoreInventoryPage.jsx';

export const routes = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'books', element: <CatalogPage /> },
      { path: 'categories', element: <CategoriesPage /> },
      { path: 'books/:id', element: <BookDetailPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      {
        element: <RequireRole roles={['user']} />,
        children: [{ path: 'me', element: <ProfilePage /> }],
      },
      {
        element: <RequireRole roles={['store', 'admin']} />,
        children: [{ path: 'account', element: <ProfilePage /> }],
      },
      {
        path: 'admin',
        element: <RequireAdmin />,
        children: [
          { index: true, element: <NotFoundPage /> },
          { path: 'books', element: <AdminBooksPage /> },
          { path: 'books/new', element: <BookFormPage /> },
          { path: 'books/:id/edit', element: <BookFormPage /> },
          { path: 'stores', element: <AdminStoresPage /> },
          { path: 'stores/new', element: <StoreFormPage /> },
          { path: 'stores/:id/edit', element: <StoreFormPage /> },
          { path: 'stores/:id/books', element: <StoreInventoryPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
