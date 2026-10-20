// Tabla de rutas de la SPA (contracts/ui-routes.md, limitada al alcance aprobado del MVP)
import { Layout } from './components/Layout.jsx';
import { RequireAdmin } from './components/RequireAdmin.jsx';
import { BookDetailPage } from './pages/BookDetailPage.jsx';
import { CatalogPage } from './pages/CatalogPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { PendingPage } from './pages/PendingPage.jsx';
import { AdminBooksPage } from './pages/admin/AdminBooksPage.jsx';
import { BookFormPage } from './pages/admin/BookFormPage.jsx';

export const routes = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <CatalogPage /> },
      { path: 'books/:id', element: <BookDetailPage /> },
      { path: 'login', element: <LoginPage /> },
      {
        path: 'admin',
        element: <RequireAdmin />,
        children: [
          { index: true, element: <NotFoundPage /> },
          { path: 'books', element: <AdminBooksPage /> },
          { path: 'books/new', element: <BookFormPage /> },
          { path: 'books/:id/edit', element: <BookFormPage /> },
          { path: 'stores', element: <PendingPage title="Establecimientos" increment={4} /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
