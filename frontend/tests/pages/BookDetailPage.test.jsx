import { render, screen, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookDetailPage } from '../../src/pages/BookDetailPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { bookDetail, storeAvailability } from '../fixtures.js';

const books = vi.hoisted(() => ({ listBooks: vi.fn(), getBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);

function renderDetail(entry = '/books/b1') {
  const router = createMemoryRouter([{ path: '/books/:id', element: <BookDetailPage /> }], {
    initialEntries: [entry],
  });
  render(<RouterProvider router={router} />);
}

describe('BookDetailPage', () => {
  beforeEach(() => {
    books.getBook.mockReset();
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('muestra los datos del libro y cada establecimiento con su precio y unidades', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({
        stores: [
          storeAvailability(),
          storeAvailability({
            store_id: 's2',
            name: 'Librería Demo Mercado',
            phone: '776 000 0000',
            price_cents: 37900,
            available: 1,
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
    const stores = screen.getAllByRole('listitem');
    expect(stores).toHaveLength(2);
    expect(within(stores[0]).getByText('5 disponibles')).toBeInTheDocument();
    expect(within(stores[1]).getByText('$379.00')).toBeInTheDocument();
    expect(within(stores[1]).getByText('1 disponible')).toBeInTheDocument();
    expect(within(stores[1]).getByText('776 000 0000')).toBeInTheDocument();
    expect(books.getBook).toHaveBeenCalledWith('b1');
  });

  it('marca como agotado un establecimiento sin unidades', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({ stores: [storeAvailability({ available: 0, is_sold_out: true })] }),
    );
    renderDetail();

    expect(await screen.findByText('Agotado')).toBeInTheDocument();
  });

  it('avisa cuando el libro no está en ningún establecimiento', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({ stores: [], publisher: null, publication_year: null, description: null }),
    );
    renderDetail();

    expect(
      await screen.findByText('Este libro no está disponible en ningún establecimiento.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Editorial')).not.toBeInTheDocument();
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
