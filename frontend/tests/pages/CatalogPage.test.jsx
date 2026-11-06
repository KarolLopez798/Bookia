import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { CatalogPage } from '../../src/pages/CatalogPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { ENSAYO, NOVELA, bookSummary, page } from '../fixtures.js';

const books = vi.hoisted(() => ({ listBooks: vi.fn(), getBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);
// Sin sesión: las tarjetas muestran el favorito del visitante (M5)
const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
// El selector de autores del menú de filtros busca en la API
vi.mock('../../src/services/authorsService.js', () => ({ listAuthors: vi.fn() }));

/** Los filtros están en un menú desplegable junto a la búsqueda. */
const openFilters = async (user = userEvent) =>
  user.click(await screen.findByRole('button', { name: /^Filtros/ }));

function renderCatalog(url = '/') {
  const router = createMemoryRouter([{ path: '/', element: <CatalogPage /> }], {
    initialEntries: [url],
  });
  auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

describe('CatalogPage', () => {
  beforeEach(() => {
    books.listBooks.mockReset();
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
    config.listGenres.mockReset().mockResolvedValue([ENSAYO, NOVELA]);
  });

  it('muestra los libros con autores, categoría y precio desde', async () => {
    books.listBooks.mockResolvedValue(
      page([
        bookSummary(),
        bookSummary({
          id: 'b2',
          title: 'Buenos presagios',
          authors: [
            { id: 'a2', name: 'Terry Pratchett' },
            { id: 'a3', name: 'Neil Gaiman' },
          ],
          min_price_cents: 34900,
          is_available: false,
          available_offers: 0,
        }),
      ]),
    );
    renderCatalog();

    const list = await screen.findByRole('region', { name: 'Libros' });
    expect(within(list).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByText('Terry Pratchett, Neil Gaiman')).toBeInTheDocument();
    // V2: precio «desde» de las librerías, o aviso si no hay existencias (FR-011 y FR-018)
    expect(screen.getByText('Desde $379.00')).toBeInTheDocument();
    expect(screen.getByText('Sin existencias')).toBeInTheDocument();
    expect(screen.queryByText('$399.00')).not.toBeInTheDocument();
    expect(screen.getByText('2 libros')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cien años de soledad/ })).toHaveAttribute(
      'href',
      '/books/b1',
    );
    expect(screen.queryByRole('navigation', { name: 'Paginación' })).not.toBeInTheDocument();
  });

  it('la categoría se elige en un selector y se refleja en la URL', async () => {
    books.listBooks.mockResolvedValue(page([bookSummary()]));
    const router = renderCatalog('/?q=soledad');

    await openFilters();
    await screen.findByRole('option', { name: 'Novela' });
    await userEvent.selectOptions(screen.getByLabelText('Categoría'), 'novela');

    expect(router.state.location.search).toBe('?q=soledad&genre=novela');
    expect(screen.getByLabelText('Categoría')).toHaveValue('novela');
    await vi.waitFor(() =>
      expect(books.listBooks).toHaveBeenLastCalledWith({ q: 'soledad', genre: 'novela', page: 1 }),
    );
  });

  it('filtra por disponibilidad y por rango de precios en pesos', async () => {
    books.listBooks.mockResolvedValue(page([bookSummary()]));
    const router = renderCatalog();
    const user = userEvent.setup();

    await openFilters(user);
    await user.click(await screen.findByLabelText('Solo con existencias'));
    expect(router.state.location.search).toBe('?available=true');

    await user.type(screen.getByLabelText('Mínimo'), '150');
    await user.type(screen.getByLabelText('Máximo'), '350.50');
    await user.click(screen.getByRole('button', { name: 'Aplicar precio' }));
    expect(router.state.location.search).toBe('?available=true&min_price=15000&max_price=35050');
    await vi.waitFor(() =>
      expect(books.listBooks).toHaveBeenLastCalledWith({
        available: 'true',
        min_price: '15000',
        max_price: '35050',
        page: 1,
      }),
    );
  });

  it('sin resultados sugiere explorar las categorías', async () => {
    books.listBooks.mockResolvedValue(page([]));
    renderCatalog();

    expect(await screen.findByRole('link', { name: 'Explorar categorías' })).toHaveAttribute(
      'href',
      '/categories',
    );
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
  });

  it('la búsqueda se aplica tras dejar de escribir', async () => {
    books.listBooks.mockResolvedValue(page([bookSummary()]));
    const router = renderCatalog();

    await userEvent.type(await screen.findByLabelText('Buscar por título o autor'), 'garcia');

    await vi.waitFor(() => expect(router.state.location.search).toBe('?q=garcia'));
  });

  it('sin resultados ofrece limpiar los filtros', async () => {
    books.listBooks.mockResolvedValue(page([]));
    const router = renderCatalog('/?q=zzz&genre=ensayo');

    expect(await screen.findByText('No hay libros que coincidan')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    expect(router.state.location.search).toBe('');
    expect(screen.getByLabelText('Buscar por título o autor')).toHaveValue('');
  });

  it('muestra la paginación cuando hay más de una página', async () => {
    books.listBooks.mockResolvedValue(page([bookSummary()], { total: 25, total_pages: 2 }));
    const router = renderCatalog();

    await userEvent.click(await screen.findByRole('button', { name: 'Siguiente →' }));

    expect(router.state.location.search).toBe('?page=2');
  });

  it('muestra el error de la API y permite reintentar', async () => {
    books.listBooks
      .mockRejectedValueOnce(
        new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'No se pudo conectar' }),
      )
      .mockResolvedValue(page([bookSummary()]));
    renderCatalog();

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('link', { name: /Cien años de soledad/ })).toBeInTheDocument();
  });

  it('los filtros están en un menú desplegable que se cierra con Esc (petición del 2026-10-26)', async () => {
    books.listBooks.mockResolvedValue(page([bookSummary()]));
    renderCatalog();
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: 'Filtros' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Categoría')).not.toBeInTheDocument();
    // La búsqueda sigue a la vista
    expect(screen.getByLabelText('Buscar por título o autor')).toBeInTheDocument();

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Categoría')).toBeInTheDocument();
    expect(screen.getByLabelText('Solo con existencias')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Mínimo'));
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    expect(screen.queryByLabelText('Categoría')).not.toBeInTheDocument();
  });

  it('el botón dice cuántos filtros hay activos y «Limpiar filtros» conserva la búsqueda', async () => {
    books.listBooks.mockResolvedValue(page([bookSummary()]));
    const router = renderCatalog(
      '/?q=rulfo&genre=novela&available=true&min_price=10000&max_price=20000',
    );
    const user = userEvent.setup();
    // Categoría, existencias y el rango de precio (cuenta como uno); la búsqueda no cuenta
    const button = await screen.findByRole('button', { name: 'Filtros: 3 activos' });
    expect(button).toHaveTextContent('Filtros (3)');

    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(router.state.location.search).toBe('?q=rulfo');
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
  });
});
