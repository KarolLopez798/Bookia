// Inventario de la librería en el móvil (H9): por debajo de 1024 px, tarjetas en lugar de tabla
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreInventoryPage } from '../../../src/pages/store/StoreInventoryPage.jsx';
import { page } from '../../fixtures.js';

const myStore = vi.hoisted(() => ({
  getMyStore: vi.fn(),
  listMyBooks: vi.fn(),
  addMyBook: vi.fn(),
  updateMyBook: vi.fn(),
  removeMyBook: vi.fn(),
}));
const books = vi.hoisted(() => ({ listBooks: vi.fn(), getBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../../src/services/myStoreService.js', () => myStore);
vi.mock('../../../src/services/booksService.js', () => books);
vi.mock('../../../src/services/configService.js', () => config);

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
  local_description: null,
  edition_notes: null,
  item_condition: 'new',
  ...overrides,
});
const store = (overrides = {}) => ({
  id: 's1',
  name: 'Librería La Esquina',
  status: 'active',
  suspension_reason: null,
  ...overrides,
});

function renderPage(path = '/store/inventory') {
  const router = createMemoryRouter(
    [{ path: '/store/inventory', element: <StoreInventoryPage /> }],
    {
      initialEntries: [path],
    },
  );
  render(<RouterProvider router={router} />);
}

describe('StoreInventoryPage en el móvil', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    myStore.getMyStore.mockReset().mockResolvedValue(store());
    myStore.listMyBooks.mockReset().mockResolvedValue(page([item()]));
    myStore.updateMyBook.mockReset();
    books.listBooks.mockReset().mockResolvedValue(page([]));
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('muestra cada libro como tarjeta, sin tabla y con las etiquetas a la vista', async () => {
    renderPage();
    const list = await screen.findByRole('list', { name: 'Libros del inventario' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const [card] = within(list).getAllByRole('listitem');
    expect(within(card).getByText('Pedro Páramo')).toBeInTheDocument();
    expect(within(card).getByText('Stock')).toBeInTheDocument();
    expect(within(card).getByLabelText('Stock de Pedro Páramo')).toHaveValue('3');
    expect(within(card).getByLabelText('Precio de la tienda de Pedro Páramo')).toHaveValue(
      '199.00',
    );
    expect(within(card).getByText('3 disponibles')).toBeInTheDocument();
    for (const name of ['Guardar', 'Ficha local de', 'Quitar']) {
      expect(within(card).getByRole('button', { name: `${name} Pedro Páramo` })).toBeVisible();
    }
  });

  it('guarda desde la tarjeta y muestra en ella los errores', async () => {
    myStore.updateMyBook.mockResolvedValue(item({ stock: 5 }));
    renderPage();
    const user = userEvent.setup();
    const stock = await screen.findByLabelText('Stock de Pedro Páramo');
    await user.clear(stock);
    await user.type(stock, '5');
    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));
    expect(myStore.updateMyBook).toHaveBeenCalledWith('b2', { stock: 5, store_price_cents: 19900 });

    await user.clear(screen.getByLabelText('Precio de la tienda de Pedro Páramo'));
    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));
    const card = screen.getByRole('listitem');
    expect(within(card).getByRole('alert')).toHaveTextContent('El precio es obligatorio');
  });

  it('con la librería suspendida la tarjeta es de solo lectura', async () => {
    myStore.getMyStore.mockResolvedValue(store({ status: 'suspended' }));
    renderPage();
    expect(await screen.findByLabelText('Stock de Pedro Páramo')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Guardar Pedro Páramo' })).not.toBeInTheDocument();
  });
});
