import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminStoresPage } from '../../src/pages/admin/AdminStoresPage.jsx';
import { page } from '../fixtures.js';

const stores = vi.hoisted(() => ({
  listStores: vi.fn(),
  getStoreDeletionImpact: vi.fn(),
  deleteStore: vi.fn(),
}));
vi.mock('../../src/services/storesService.js', () => stores);

const CENTRO = {
  id: 's1',
  name: 'Librería Demo Centro',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00; S 10:00–14:00',
  phone: null,
};
const KIOSCO = { ...CENTRO, id: 's2', name: 'Kiosco Cultural Demo', phone: '776 000 0000' };

function renderPage() {
  const router = createMemoryRouter([{ path: '/admin/stores', element: <AdminStoresPage /> }], {
    initialEntries: ['/admin/stores'],
  });
  render(<RouterProvider router={router} />);
  return router;
}

describe('AdminStoresPage', () => {
  beforeEach(() => {
    stores.listStores.mockReset().mockResolvedValue(page([KIOSCO, CENTRO]));
    stores.getStoreDeletionImpact.mockReset().mockResolvedValue({
      books: 4,
      active_reservations: 0,
    });
    stores.deleteStore.mockReset().mockResolvedValue(null);
  });

  it('muestra cada establecimiento con sus datos y sus acciones', async () => {
    renderPage();

    const centro = (await screen.findByRole('heading', { name: 'Librería Demo Centro' })).closest(
      'li',
    );
    expect(within(centro).getByText('Sin teléfono')).toBeInTheDocument();
    expect(
      within(centro).getByRole('link', { name: 'Inventario de Librería Demo Centro' }),
    ).toHaveAttribute('href', '/admin/stores/s1/books');
    expect(screen.getByText('776 000 0000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Editar Kiosco Cultural Demo' })).toHaveAttribute(
      'href',
      '/admin/stores/s2/edit',
    );
  });

  it('pide confirmación con los libros afectados y elimina el establecimiento', async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Eliminar Librería Demo Centro' }));
    const dialog = screen.getByRole('dialog', { name: '¿Eliminar «Librería Demo Centro»?' });
    expect(
      await within(dialog).findByText('Se quitarán 4 libros de este establecimiento.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar establecimiento' }));

    expect(stores.deleteStore).toHaveBeenCalledWith('s1');
    expect(await screen.findByText('Establecimiento eliminado')).toBeInTheDocument();
    expect(stores.listStores).toHaveBeenCalledTimes(2);
  });

  it('muestra un estado vacío sin establecimientos', async () => {
    stores.listStores.mockResolvedValue(page([]));
    renderPage();

    expect(await screen.findByText('Todavía no hay establecimientos')).toBeInTheDocument();
  });
});
