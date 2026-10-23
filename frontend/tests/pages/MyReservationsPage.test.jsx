// Reservas del lector (/me/reservations; T061 y T071, FR-031 y FR-033)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MyReservationsPage } from '../../src/pages/MyReservationsPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { page } from '../fixtures.js';
import { acceptedReservation, reservation } from '../reservationFixtures.js';

const service = vi.hoisted(() => ({ listMyReservations: vi.fn(), cancelMyReservation: vi.fn() }));
vi.mock('../../src/services/reservationsService.js', () => service);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/configService.js', () => config);

const CANCELLED = reservation({
  id: 'r3',
  book: { id: 'b3', title: 'Aura' },
  status: 'cancelled',
  expires_at: null,
  closed_at: '2026-10-23T10:00:00Z',
  close_reason: 'store_cancelled',
  close_note: 'Ejemplar dañado',
});

function renderPage(path = '/me/reservations') {
  const router = createMemoryRouter(
    [
      { path: '/me/reservations', element: <MyReservationsPage /> },
      { path: '/books', element: <p>Catálogo</p> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const cardOf = (title) => screen.getByRole('heading', { name: title }).closest('li');

describe('MyReservationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.getConfig.mockResolvedValue({ currency: 'MXN' });
    service.listMyReservations.mockResolvedValue(
      page([reservation(), acceptedReservation(), CANCELLED]),
    );
    service.cancelMyReservation.mockResolvedValue(CANCELLED);
  });

  it('muestra cada reserva con la librería, el precio, el estado, las fechas y el motivo', async () => {
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Cien años de soledad' }),
    ).toBeInTheDocument();
    const pending = cardOf('Cien años de soledad');
    expect(within(pending).getByText('Pendiente')).toBeInTheDocument();
    expect(within(pending).getByText('Librería Demo Centro')).toBeInTheDocument();
    expect(within(pending).getByText(/Dirección de ejemplo 1/)).toBeInTheDocument();
    expect(within(pending).getByText('$399.00')).toBeInTheDocument();
    expect(within(pending).getByText('Vence sin respuesta')).toBeInTheDocument();
    expect(within(pending).getByRole('link', { name: 'Cien años de soledad' })).toHaveAttribute(
      'href',
      '/books/b1',
    );

    const accepted = cardOf('Pedro Páramo');
    expect(within(accepted).getByText('Aceptada')).toBeInTheDocument();
    expect(within(accepted).getByText('Recoger antes del')).toBeInTheDocument();

    const cancelled = cardOf('Aura');
    expect(within(cancelled).getByText('Cancelada')).toBeInTheDocument();
    expect(
      within(cancelled).getByText('La canceló la librería. Motivo: Ejemplar dañado'),
    ).toBeInTheDocument();
    expect(within(cancelled).queryByRole('button')).not.toBeInTheDocument();
    expect(service.listMyReservations).toHaveBeenCalledWith({ status: undefined, page: 1 });
  });

  it('filtra por estado', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Aceptadas' }));
    expect(service.listMyReservations).toHaveBeenLastCalledWith({ status: 'accepted', page: 1 });
    expect(screen.getByRole('button', { name: 'Aceptadas' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('cancela una reserva activa tras confirmarlo', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar la reserva de «Pedro Páramo»' }),
    );
    const dialog = screen.getByRole('dialog', { name: '¿Cancelar la reserva de «Pedro Páramo»?' });
    expect(within(dialog).getByText(/volverá a tener disponible/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Sí, cancelar la reserva' }));
    expect(service.cancelMyReservation).toHaveBeenCalledWith('r2');
    expect(await screen.findByText('Reserva cancelada')).toBeInTheDocument();
    expect(service.listMyReservations).toHaveBeenCalledTimes(2);
  });

  it('muestra en el diálogo el error de una cancelación que ya no procede', async () => {
    service.cancelMyReservation.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'INVALID_TRANSITION',
        message: 'La reserva ya no admite esta acción',
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar la reserva de «Cien años de soledad»' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Sí, cancelar la reserva' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'La reserva ya no admite esta acción',
    );
  });

  it('sin reservas sugiere explorar el catálogo', async () => {
    service.listMyReservations.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('Todavía no tienes reservas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar el catálogo' })).toHaveAttribute(
      'href',
      '/books',
    );
  });

  it('con un filtro sin resultados lo explica', async () => {
    service.listMyReservations.mockResolvedValue(page([]));
    renderPage('/me/reservations?status=expired');
    expect(await screen.findByText('No tienes reservas en este estado')).toBeInTheDocument();
  });
});
