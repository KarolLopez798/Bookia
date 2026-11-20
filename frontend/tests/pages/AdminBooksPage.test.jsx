import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminBooksPage,
  communityImpactText,
  reservationsImpactText,
} from '../../src/pages/admin/AdminBooksPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { bookSummary, page } from '../fixtures.js';

const books = vi.hoisted(() => ({
  listBooks: vi.fn(),
  getBookDeletionImpact: vi.fn(),
  deleteBook: vi.fn(),
}));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);

const PEDRO = bookSummary({ id: 'b2', title: 'Pedro Páramo', price_cents: 21900 });

function renderPage(entry = { pathname: '/admin/books' }) {
  const router = createMemoryRouter([{ path: '/admin/books', element: <AdminBooksPage /> }], {
    initialEntries: [entry],
  });
  render(<RouterProvider router={router} />);
  return router;
}

describe('AdminBooksPage', () => {
  beforeEach(() => {
    books.listBooks.mockReset().mockResolvedValue(page([bookSummary(), PEDRO]));
    books.getBookDeletionImpact.mockReset().mockResolvedValue({
      stores: 1,
      active_reservations: 0,
      favorites: 0,
    });
    books.deleteBook.mockReset().mockResolvedValue(null);
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('lista los libros con enlaces de edición', async () => {
    renderPage();

    const row = (await screen.findByText('Pedro Páramo')).closest('tr');
    expect(within(row).getByText('$219.00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Editar Pedro Páramo' })).toHaveAttribute(
      'href',
      '/admin/books/b2/edit',
    );
    expect(screen.getByRole('link', { name: 'Nuevo libro' })).toHaveAttribute(
      'href',
      '/admin/books/new',
    );
  });

  it('pide confirmación con el impacto y elimina el libro', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Eliminar Pedro Páramo' }));
    const dialog = screen.getByRole('dialog', { name: '¿Eliminar «Pedro Páramo»?' });
    expect(await within(dialog).findByText('Se quitará de 1 establecimiento.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Eliminar libro' }));

    expect(books.deleteBook).toHaveBeenCalledWith('b2');
    expect(await screen.findByText('Libro eliminado')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(books.listBooks).toHaveBeenCalledTimes(2);
  });

  it('Esc cierra el diálogo sin borrar', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Eliminar Pedro Páramo' }));
    await screen.findByText('Se quitará de 1 establecimiento.');
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(books.deleteBook).not.toHaveBeenCalled();
  });

  it('muestra el error de la baja dentro del diálogo', async () => {
    books.deleteBook.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Error inesperado' }),
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Eliminar Pedro Páramo' }));
    await screen.findByText('Se quitará de 1 establecimiento.');
    await user.click(screen.getByRole('button', { name: 'Eliminar libro' }));

    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Error inesperado');
  });

  it('muestra el aviso que llega con la navegación tras guardar', async () => {
    renderPage({ pathname: '/admin/books', state: { toast: 'Libro guardado' } });

    expect(await screen.findByText('Libro guardado')).toBeInTheDocument();
  });

  it('busca por título o autor y lo refleja en la URL', async () => {
    const router = renderPage();

    await userEvent.type(await screen.findByLabelText('Buscar por título o autor'), 'rulfo');

    await vi.waitFor(() => expect(router.state.location.search).toBe('?q=rulfo'));
    // La URL cambia antes de que React vuelva a pintar y lance la nueva petición: se espera también
    await vi.waitFor(() =>
      expect(books.listBooks).toHaveBeenLastCalledWith({ q: 'rulfo', page: 1 }),
    );
  });
});

describe('communityImpactText (M5)', () => {
  it('avisa de los favoritos y las reseñas que se borran con el libro', () => {
    expect(communityImpactText({ favorites: 0, reviews: 0 })).toBe('');
    expect(communityImpactText({ favorites: 1, reviews: 0 })).toBe(
      'También se borrarán 1 favorito.',
    );
    expect(communityImpactText({ favorites: 2, reviews: 1 })).toBe(
      'También se borrarán 2 favoritos y 1 reseña.',
    );
    expect(communityImpactText({ reviews: 3 })).toBe('También se borrarán 3 reseñas.');
  });
});

describe('reservationsImpactText (M4)', () => {
  it('avisa de las reservas activas que se cancelarán', () => {
    expect(reservationsImpactText({ active_reservations: 0 })).toBe('');
    expect(reservationsImpactText({})).toBe('');
    expect(reservationsImpactText({ active_reservations: 1 })).toBe(
      'Se cancelará 1 reserva activa y se avisará al lector.',
    );
    expect(reservationsImpactText({ active_reservations: 3 })).toBe(
      'Se cancelarán 3 reservas activas y se avisará a los lectores.',
    );
  });
});

// H9: por debajo de 1024 px los libros se muestran en tarjetas
describe('AdminBooksPage en el móvil', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    books.listBooks.mockReset().mockResolvedValue(page([PEDRO]));
    books.getBookDeletionImpact.mockReset().mockResolvedValue({ stores: 0 });
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('muestra cada libro como tarjeta con sus datos y acciones', async () => {
    renderPage();
    const list = await screen.findByRole('list', { name: 'Libros' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const [card] = within(list).getAllByRole('listitem');
    expect(within(card).getByText('Pedro Páramo')).toBeInTheDocument();
    expect(within(card).getByText('$219.00')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Editar Pedro Páramo' })).toHaveAttribute(
      'href',
      '/admin/books/b2/edit',
    );
    const user = userEvent.setup();
    await user.click(within(card).getByRole('button', { name: 'Eliminar Pedro Páramo' }));
    expect(screen.getByRole('dialog', { name: '¿Eliminar «Pedro Páramo»?' })).toBeInTheDocument();
  });
});
