import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreInventoryPage } from '../../src/pages/admin/StoreInventoryPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { bookSummary, page } from '../fixtures.js';

const stores = vi.hoisted(() => ({
  getStore: vi.fn(),
  listStoreBooks: vi.fn(),
  addStoreBook: vi.fn(),
  updateStoreBook: vi.fn(),
  removeStoreBook: vi.fn(),
}));
const books = vi.hoisted(() => ({ listBooks: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/storesService.js', () => stores);
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);

const item = (overrides = {}) => ({
  book_id: 'b2',
  title: 'Pedro Páramo',
  authors: [{ id: 'a1', name: 'Juan Rulfo' }],
  isbn: '9788437604183',
  stock: 3,
  reserved_count: 0,
  available: 3,
  store_price_cents: 19900,
  effective_price_cents: 19900,
  ...overrides,
});

function renderPage() {
  const router = createMemoryRouter(
    [{ path: '/admin/stores/:id/books', element: <StoreInventoryPage /> }],
    { initialEntries: ['/admin/stores/s1/books'] },
  );
  render(<RouterProvider router={router} />);
}

describe('StoreInventoryPage', () => {
  beforeEach(() => {
    stores.getStore.mockReset().mockResolvedValue({ id: 's1', name: 'Librería Demo Centro' });
    stores.listStoreBooks.mockReset().mockResolvedValue(page([item()]));
    stores.addStoreBook.mockReset().mockResolvedValue(item());
    stores.updateStoreBook.mockReset();
    stores.removeStoreBook.mockReset().mockResolvedValue(null);
    books.listBooks.mockReset().mockResolvedValue(
      page([
        bookSummary({
          id: 'b9',
          title: 'Rayuela',
          authors: [{ id: 'a3', name: 'Julio Cortázar' }],
        }),
      ]),
    );
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('muestra el inventario con el precio en tienda y la disponibilidad', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Inventario · Librería Demo Centro' }),
    ).toBeInTheDocument();
    const row = screen.getByText('Pedro Páramo').closest('tr');
    expect(within(row).getByLabelText('Stock de Pedro Páramo')).toHaveValue('3');
    expect(within(row).getByLabelText('Precio de Pedro Páramo')).toHaveValue('199.00');
    expect(within(row).getByText('$199.00')).toBeInTheDocument();
    expect(within(row).getByText('3 disponibles')).toBeInTheDocument();
    expect(stores.listStoreBooks).toHaveBeenCalledWith('s1', { page: 1 });
  });

  it('edita el stock y el precio de la tienda', async () => {
    stores.updateStoreBook.mockResolvedValue(
      item({ stock: 5, available: 5, store_price_cents: 21900, effective_price_cents: 21900 }),
    );
    renderPage();
    const user = userEvent.setup();

    const stock = await screen.findByLabelText('Stock de Pedro Páramo');
    await user.clear(stock);
    await user.type(stock, '5');
    const price = screen.getByLabelText('Precio de Pedro Páramo');
    await user.clear(price);
    await user.type(price, '219');
    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));

    expect(stores.updateStoreBook).toHaveBeenCalledWith('s1', 'b2', {
      stock: 5,
      store_price_cents: 21900,
    });
    expect(await screen.findByText('Inventario actualizado')).toBeInTheDocument();
  });

  it('V2: el precio vacío no se envía porque es obligatorio', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.clear(await screen.findByLabelText('Precio de Pedro Páramo'));
    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));

    expect(stores.updateStoreBook).not.toHaveBeenCalled();
    const row = screen.getByText('Pedro Páramo').closest('tr');
    expect(within(row).getByRole('alert')).toHaveTextContent('El precio es obligatorio');
  });

  it('muestra el 409 de la API en la fila', async () => {
    stores.updateStoreBook.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'STOCK_BELOW_RESERVED',
        message: 'Hay 2 unidades reservadas',
      }),
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Guardar Pedro Páramo' }));

    const row = screen.getByText('Pedro Páramo').closest('tr');
    expect(await within(row).findByRole('alert')).toHaveTextContent('Hay 2 unidades reservadas');
  });

  it('añade un libro buscado con stock y precio de la tienda', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Libro (busca por título o autor)'), 'rayuela');
    await user.click(await screen.findByRole('button', { name: 'Rayuela · Julio Cortázar' }));
    await user.type(screen.getByLabelText('Stock *'), '2');
    await user.type(screen.getByLabelText('Precio de la tienda *'), '299');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(stores.addStoreBook).toHaveBeenCalledWith('s1', {
      book_id: 'b9',
      stock: 2,
      store_price_cents: 29900,
    });
    expect(await screen.findByText('Libro añadido al establecimiento')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Crear/ })).not.toBeInTheDocument();
  });

  it('muestra el libro ya asociado en el campo del libro', async () => {
    stores.addStoreBook.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'ALREADY_ASSOCIATED',
        message: 'El libro ya está asociado a ese establecimiento',
      }),
    );
    renderPage();
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Libro (busca por título o autor)'), 'rayuela');
    await user.click(await screen.findByRole('button', { name: 'Rayuela · Julio Cortázar' }));
    await user.type(screen.getByLabelText('Stock *'), '1');
    await user.type(screen.getByLabelText('Precio de la tienda *'), '150');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));

    expect(
      await screen.findByText('El libro ya está asociado a ese establecimiento'),
    ).toBeInTheDocument();
  });

  it('pide un libro y un stock válido antes de añadir', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Añadir' }));

    expect(stores.addStoreBook).not.toHaveBeenCalled();
    expect(screen.getByText('Elige un libro')).toBeInTheDocument();
  });

  it('quita un libro tras confirmarlo', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Quitar Pedro Páramo' }));
    const dialog = screen.getByRole('dialog', {
      name: '¿Quitar «Pedro Páramo» de este establecimiento?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Quitar libro' }));

    expect(stores.removeStoreBook).toHaveBeenCalledWith('s1', 'b2');
    expect(await screen.findByText('Libro quitado del establecimiento')).toBeInTheDocument();
  });
});
