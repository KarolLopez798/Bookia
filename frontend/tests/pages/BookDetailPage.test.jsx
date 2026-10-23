import { render, screen, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { BookDetailPage } from '../../src/pages/BookDetailPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { bookDetail, offer, page } from '../fixtures.js';

const books = vi.hoisted(() => ({ listBooks: vi.fn(), getBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);
// M4 y M5: la ficha incluye «Reservar», el favorito y las reseñas (sus casos están en BookDetailReviews.test.jsx)
const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
const reviews = vi.hoisted(() => ({ listBookReviews: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
vi.mock('../../src/services/reviewsService.js', () => reviews);

function renderDetail(entry = '/books/b1') {
  const router = createMemoryRouter([{ path: '/books/:id', element: <BookDetailPage /> }], {
    initialEntries: [entry],
  });
  auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  reviews.listBookReviews.mockResolvedValue(page([]));
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe('BookDetailPage', () => {
  beforeEach(() => {
    books.getBook.mockReset();
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('muestra los datos del libro y cada establecimiento con su precio y unidades', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({
        offers: [
          offer(),
          offer({
            store_id: 's2',
            store_name: 'Librería Demo Mercado',
            phone: '776 000 0000',
            price_cents: 37900,
            available: 1,
            item_condition: 'used',
            edition_notes: 'Tapa dura, 2019',
            local_description: 'Ejemplar con dedicatoria.',
          }),
        ],
      }),
    );
    renderDetail();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cien años de soledad' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Vintage Español')).toBeInTheDocument();
    expect(screen.getByText('9780307474728')).toBeInTheDocument();
    const stores = within(
      screen.getByRole('heading', { name: 'Dónde conseguirlo' }).parentElement,
    ).getAllByRole('listitem');
    expect(stores).toHaveLength(2);
    expect(within(stores[0]).getByText('5 disponibles')).toBeInTheDocument();
    expect(within(stores[1]).getByText('$379.00')).toBeInTheDocument();
    expect(within(stores[1]).getByText('1 disponible')).toBeInTheDocument();
    expect(within(stores[1]).getByText('776 000 0000')).toBeInTheDocument();
    // Ficha local de la librería (FR-021)
    expect(within(stores[1]).getByText('Usado · Tapa dura, 2019')).toBeInTheDocument();
    expect(within(stores[1]).getByText('Ejemplar con dedicatoria.')).toBeInTheDocument();
    // El precio de referencia no se muestra en la ficha pública (FR-018)
    expect(screen.queryByText('Precio de referencia')).not.toBeInTheDocument();
    expect(screen.getByText('Todavía no tiene calificaciones.')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Portada genérica de Cien años de soledad' }),
    ).toBeInTheDocument();
    expect(books.getBook).toHaveBeenCalledWith('b1');
  });

  it('ofrece reservar en las librerías con existencias (FR-012, M4)', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({
        offers: [
          offer(),
          offer({ store_id: 's2', store_name: 'Sin stock', available: 0, can_reserve: false }),
        ],
      }),
    );
    renderDetail();
    const reserve = await screen.findByRole('link', { name: 'Inicia sesión para reservar' });
    expect(reserve).toHaveAttribute('href', '/login?next=%2Fbooks%2Fb1');
    expect(screen.getAllByRole('link', { name: 'Inicia sesión para reservar' })).toHaveLength(1);
  });

  it('marca como agotado un establecimiento sin unidades', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({ offers: [offer({ available: 0, is_sold_out: true, can_reserve: false })] }),
    );
    renderDetail();

    expect(await screen.findByText('Agotado')).toBeInTheDocument();
    expect(
      screen.getByText('Actualmente no hay existencias en ninguna librería.'),
    ).toBeInTheDocument();
  });

  it('avisa cuando el libro no está en ningún establecimiento', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({
        offers: [],
        isbn: null,
        publisher: null,
        publication_year: null,
        description: null,
      }),
    );
    renderDetail();

    expect(
      await screen.findByText('Actualmente no hay existencias en ninguna librería.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Editorial')).not.toBeInTheDocument();
    expect(screen.queryByText('ISBN')).not.toBeInTheDocument();
  });

  it('muestra la portada, el promedio y los lectores que cuentan', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({ cover_url: 'https://ejemplo.com/p.jpg', rating_avg: 4.25, rating_users: 7 }),
    );
    renderDetail();

    expect(
      await screen.findByRole('img', { name: 'Portada de Cien años de soledad' }),
    ).toHaveAttribute('src', 'https://ejemplo.com/p.jpg');
    expect(screen.getByText(/4\.3 de 5 · 7 lectores/)).toBeInTheDocument();
  });

  it('muestra la página 404 si el libro no existe', async () => {
    books.getBook.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Libro no encontrado' }),
    );
    renderDetail('/books/000000000000000000000000');

    expect(
      await screen.findByRole('heading', { name: 'No encontramos esta página' }),
    ).toBeInTheDocument();
  });

  it('muestra otros errores con la opción de reintentar', async () => {
    books.getBook.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Error inesperado' }),
    );
    renderDetail();

    expect(await screen.findByRole('alert')).toHaveTextContent('Error inesperado');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});
