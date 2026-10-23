// Panel de la librería (/store; T071): acceso a las reservas con el número de pendientes
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreDashboardPage } from '../../../src/pages/store/StoreDashboardPage.jsx';
import { page } from '../../fixtures.js';
import { reservation } from '../../reservationFixtures.js';

const myStore = vi.hoisted(() => ({ getMyStore: vi.fn() }));
vi.mock('../../../src/services/myStoreService.js', () => myStore);
const reservations = vi.hoisted(() => ({ listStoreReservations: vi.fn() }));
vi.mock('../../../src/services/reservationsService.js', () => reservations);

const STORE = {
  id: 's1',
  name: 'Librería Demo Centro',
  address: 'Centro',
  opening_hours: 'L–V 9–19',
  phone: null,
  status: 'active',
  suspension_reason: null,
  pickup_window_days: 3,
};

function renderPage() {
  const router = createMemoryRouter([{ path: '/store', element: <StoreDashboardPage /> }], {
    initialEntries: ['/store'],
  });
  render(<RouterProvider router={router} />);
}

describe('StoreDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    myStore.getMyStore.mockResolvedValue(STORE);
  });

  it('enlaza con las reservas e indica cuántas esperan respuesta', async () => {
    reservations.listStoreReservations.mockResolvedValue(
      page([reservation(), reservation({ id: 'r2' })]),
    );
    renderPage();
    expect(await screen.findByText('2 pendientes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Reservas/ })).toHaveAttribute(
      'href',
      '/store/reservations',
    );
    expect(reservations.listStoreReservations).toHaveBeenCalledWith({ status: 'pending' });
    expect(screen.queryByText(/próximamente/)).not.toBeInTheDocument();
  });

  it('sin pendientes lo indica', async () => {
    reservations.listStoreReservations.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('Sin solicitudes pendientes')).toBeInTheDocument();
  });

  it('si no se puede contar, el acceso sigue disponible', async () => {
    reservations.listStoreReservations.mockRejectedValue(new Error('sin red'));
    renderPage();
    expect(await screen.findByRole('link', { name: 'Reservas' })).toBeInTheDocument();
  });
});
