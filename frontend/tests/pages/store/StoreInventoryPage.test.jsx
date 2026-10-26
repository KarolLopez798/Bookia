// Inventario de la librería (T043; casos de V1 trasladados desde tests/pages, T105)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreInventoryPage } from '../../../src/pages/store/StoreInventoryPage.jsx';
import { ApiError } from '../../../src/services/apiClient.js';
import { bookDetail, bookSummary, page } from '../../fixtures.js';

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

describe('StoreInventoryPage', () => {
  beforeEach(() => {
    myStore.getMyStore.mockReset().mockResolvedValue(store());
    myStore.listMyBooks.mockReset().mockResolvedValue(page([item()]));
    myStore.addMyBook.mockReset().mockResolvedValue(item());
    myStore.updateMyBook.mockReset();
    myStore.removeMyBook.mockReset().mockResolvedValue(null);
    books.listBooks.mockReset().mockResolvedValue(
      page([
        bookSummary({
          id: 'b9',
          title: 'Rayuela',
          authors: [{ id: 'a3', name: 'Julio Cortázar' }],
        }),
      ]),
    );
    books.getBook.mockReset();
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
  });

  it('muestra el inventario de la sesión con el precio en tienda y la disponibilidad', async () => {
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Inventario · Librería La Esquina' }),
    ).toBeInTheDocument();
    const row = screen.getByText('Pedro Páramo').closest('tr');
    expect(within(row).getByLabelText('Stock de Pedro Páramo')).toHaveValue('3');
    expect(within(row).getByLabelText('Precio de Pedro Páramo')).toHaveValue('199.00');
    expect(within(row).getByText('$199.00')).toBeInTheDocument();
    expect(within(row).getByText('3 disponibles')).toBeInTheDocument();
    expect(myStore.listMyBooks).toHaveBeenCalledWith({ q: undefined, page: 1 });
  });

  it('edita el stock y el precio de la tienda', async () => {
    myStore.updateMyBook.mockResolvedValue(item({ stock: 5, store_price_cents: 21900 }));
    renderPage();
    const user = userEvent.setup();
    const stock = await screen.findByLabelText('Stock de Pedro Páramo');
    await user.clear(stock);
    await user.type(stock, '5');
    const price = screen.getByLabelText('Precio de Pedro Páramo');
    await user.clear(price);
    await user.type(price, '219');
    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));
    expect(myStore.updateMyBook).toHaveBeenCalledWith('b2', { stock: 5, store_price_cents: 21900 });
    expect(await screen.findByText('Inventario actualizado')).toBeInTheDocument();
  });

  it('el precio vacío no se envía porque es obligatorio', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.clear(await screen.findByLabelText('Precio de Pedro Páramo'));
    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));
    expect(myStore.updateMyBook).not.toHaveBeenCalled();
    const row = screen.getByText('Pedro Páramo').closest('tr');
    expect(within(row).getByRole('alert')).toHaveTextContent('El precio es obligatorio');
  });

  it('muestra el 409 de la API en la fila', async () => {
    myStore.updateMyBook.mockRejectedValue(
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
    await user.click(await screen.findByRole('option', { name: 'Rayuela · Julio Cortázar' }));
    await user.type(screen.getByLabelText('Stock *'), '2');
    await user.type(screen.getByLabelText('Precio de la tienda *'), '299');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));
    expect(myStore.addMyBook).toHaveBeenCalledWith({
      book_id: 'b9',
      stock: 2,
      store_price_cents: 29900,
    });
    expect(await screen.findByText('Libro añadido a tu inventario')).toBeInTheDocument();
  });

  it('muestra el libro ya asociado en el campo del libro', async () => {
    myStore.addMyBook.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'ALREADY_ASSOCIATED',
        message: 'El libro ya está asociado a ese establecimiento',
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Libro (busca por título o autor)'), 'rayuela');
    await user.click(await screen.findByRole('option', { name: 'Rayuela · Julio Cortázar' }));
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
    expect(myStore.addMyBook).not.toHaveBeenCalled();
    expect(screen.getByText('Elige un libro')).toBeInTheDocument();
  });

  it('retira un libro tras confirmarlo', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Quitar Pedro Páramo' }));
    const dialog = screen.getByRole('dialog', {
      name: '¿Retirar «Pedro Páramo» de tu inventario?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Retirar libro' }));
    expect(myStore.removeMyBook).toHaveBeenCalledWith('b2');
    expect(await screen.findByText('Libro retirado de tu inventario')).toBeInTheDocument();
  });

  it('edita la ficha local sin tocar el stock ni el precio', async () => {
    myStore.updateMyBook.mockResolvedValue(
      item({ edition_notes: 'Tapa dura', item_condition: 'used' }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ficha local de Pedro Páramo' }));
    const dialog = screen.getByRole('dialog', { name: 'Ficha local de «Pedro Páramo»' });
    await user.selectOptions(within(dialog).getByLabelText('Estado del ejemplar'), 'used');
    await user.type(within(dialog).getByLabelText('Notas de la edición'), 'Tapa dura');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar ficha' }));
    expect(myStore.updateMyBook).toHaveBeenCalledWith('b2', {
      local_description: null,
      edition_notes: 'Tapa dura',
      item_condition: 'used',
    });
    expect(await screen.findByText('Ficha local guardada')).toBeInTheDocument();
  });

  it('con la librería suspendida es de solo lectura', async () => {
    myStore.getMyStore.mockResolvedValue(
      store({ status: 'suspended', suspension_reason: 'Revisión' }),
    );
    renderPage();
    expect(await screen.findByText('Tu librería está suspendida')).toBeInTheDocument();
    expect(screen.getByText(/Motivo: Revisión/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Añadir' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar Pedro Páramo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Proponer/ })).not.toBeInTheDocument();
  });

  it('preselecciona el libro que llega con ?add= desde «Proponer un libro»', async () => {
    books.getBook.mockResolvedValue(
      bookDetail({
        id: 'b7',
        title: 'El llano en llamas',
        authors: [{ id: 'a1', name: 'Juan Rulfo' }],
      }),
    );
    renderPage('/store/inventory?add=b7');
    const user = userEvent.setup();
    expect(await screen.findByText('El llano en llamas · Juan Rulfo')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Stock *'), '1');
    await user.type(screen.getByLabelText('Precio de la tienda *'), '180');
    await user.click(screen.getByRole('button', { name: 'Añadir' }));
    expect(myStore.addMyBook).toHaveBeenCalledWith({
      book_id: 'b7',
      stock: 1,
      store_price_cents: 18000,
    });
  });

  it('anuncia los precios en revisión y avisa al guardar un precio que la necesita (T111)', async () => {
    myStore.listMyBooks.mockResolvedValue(
      page([
        item({ pending_price_cents: 400000, is_listed: true }),
        item({
          book_id: 'b3',
          title: 'Rayuela',
          store_price_cents: 350000,
          pending_price_cents: 350000,
          is_listed: false,
        }),
      ]),
    );
    myStore.updateMyBook.mockResolvedValue(item({ pending_price_cents: 450000 }));
    renderPage();
    const user = userEvent.setup();
    expect(
      await screen.findByText('Precio de $4,000.00 en revisión; se sigue mostrando $199.00'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Sin publicar: el precio de $3,500.00 espera la revisión del administrador'),
    ).toBeInTheDocument();
    // El campo muestra el precio pedido, no el publicado
    expect(screen.getByLabelText('Precio de Pedro Páramo')).toHaveValue('4000.00');

    await user.click(screen.getByRole('button', { name: 'Guardar Pedro Páramo' }));
    expect(
      await screen.findByText(
        'Inventario actualizado. El precio nuevo espera la revisión del administrador',
      ),
    ).toBeInTheDocument();
  });
});
