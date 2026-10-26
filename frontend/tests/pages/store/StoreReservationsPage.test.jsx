// Reservas de la librería (/store/reservations; T061 y T071, FR-028 a FR-031 y FR-037)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreReservationsPage } from '../../../src/pages/store/StoreReservationsPage.jsx';
import { ApiError } from '../../../src/services/apiClient.js';
import { page } from '../../fixtures.js';
import { acceptedReservation, reservation } from '../../reservationFixtures.js';

const reservations = vi.hoisted(() => ({
  listStoreReservations: vi.fn(),
  acceptReservation: vi.fn(),
  rejectReservation: vi.fn(),
  cancelStoreReservation: vi.fn(),
  pickupReservation: vi.fn(),
}));
vi.mock('../../../src/services/reservationsService.js', () => reservations);
const myStore = vi.hoisted(() => ({ getMyStore: vi.fn() }));
vi.mock('../../../src/services/myStoreService.js', () => myStore);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../../src/services/configService.js', () => config);

const STORE = {
  id: 's1',
  name: 'Librería Demo Centro',
  status: 'active',
  suspension_reason: null,
  pickup_window_days: 3,
};
const PENDING = reservation({ reader: { name: 'Ana Lectora' } });
const ACCEPTED = acceptedReservation({ reader: { name: 'Luis Lector' } });

function renderPage(path = '/store/reservations') {
  const router = createMemoryRouter(
    [{ path: '/store/reservations', element: <StoreReservationsPage /> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
}

const cardOf = (title) => screen.getByRole('heading', { name: title }).closest('li');

describe('StoreReservationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.getConfig.mockResolvedValue({ currency: 'MXN' });
    myStore.getMyStore.mockResolvedValue(STORE);
    reservations.listStoreReservations.mockResolvedValue(page([PENDING, ACCEPTED]));
    for (const action of [
      'acceptReservation',
      'rejectReservation',
      'cancelStoreReservation',
      'pickupReservation',
    ]) {
      reservations[action].mockResolvedValue(PENDING);
    }
  });

  it('empieza por las pendientes y muestra el nombre del lector', async () => {
    renderPage();
    expect(await screen.findByText('Lector: Ana Lectora')).toBeInTheDocument();
    expect(reservations.listStoreReservations).toHaveBeenCalledWith({
      status: 'pending',
      page: 1,
    });
    expect(screen.getByRole('button', { name: 'Pendientes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Todas' }));
    expect(reservations.listStoreReservations).toHaveBeenLastCalledWith({
      status: undefined,
      page: 1,
    });
  });

  it('acepta una pendiente con el plazo de recogida de la librería', async () => {
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Lector: Ana Lectora');
    await user.click(
      within(cardOf('Cien años de soledad')).getByRole('button', {
        name: /^Aceptar la reserva de /,
      }),
    );
    const dialog = screen.getByRole('dialog', {
      name: '¿Aceptar la reserva de «Cien años de soledad»?',
    });
    expect(within(dialog).getByText(/3 días para recogerlo/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar reserva' }));
    expect(reservations.acceptReservation).toHaveBeenCalledWith('r1');
    expect(await screen.findByText('Reserva aceptada')).toBeInTheDocument();
    expect(reservations.listStoreReservations).toHaveBeenCalledTimes(2);
  });

  it('muestra el aviso de existencias insuficientes al aceptar', async () => {
    reservations.acceptReservation.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'OUT_OF_STOCK',
        message: 'No hay unidades disponibles de este libro en la librería',
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Lector: Ana Lectora');
    await user.click(
      within(cardOf('Cien años de soledad')).getByRole('button', {
        name: /^Aceptar la reserva de /,
      }),
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar reserva' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'No hay unidades disponibles',
    );
  });

  it('rechaza con una nota opcional', async () => {
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Lector: Ana Lectora');
    await user.click(
      within(cardOf('Cien años de soledad')).getByRole('button', {
        name: /^Rechazar la reserva de /,
      }),
    );
    const dialog = screen.getByRole('dialog', {
      name: '¿Rechazar la reserva de «Cien años de soledad»?',
    });
    await user.type(
      within(dialog).getByLabelText('Nota para el lector (opcional)'),
      ' Sin ejemplares ',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar reserva' }));
    expect(reservations.rejectReservation).toHaveBeenCalledWith('r1', 'Sin ejemplares');
    expect(await screen.findByText('Reserva rechazada')).toBeInTheDocument();
  });

  it('cancelar una aceptada exige un motivo', async () => {
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Lector: Luis Lector');
    // H2: cada botón dice de qué lector y libro es la reserva
    expect(
      screen.getByRole('button', {
        name: 'Confirmar la recogida de la reserva de Luis Lector de «Pedro Páramo»',
      }),
    ).toBeInTheDocument();
    await user.click(
      within(cardOf('Pedro Páramo')).getByRole('button', { name: /^Cancelar la reserva de / }),
    );
    const dialog = screen.getByRole('dialog', { name: '¿Cancelar la reserva de «Pedro Páramo»?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar reserva' }));
    expect(reservations.cancelStoreReservation).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Indica el motivo de la cancelación')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Motivo de la cancelación *'), 'Ejemplar dañado');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar reserva' }));
    expect(reservations.cancelStoreReservation).toHaveBeenCalledWith('r2', 'Ejemplar dañado');
    expect(await screen.findByText('Reserva cancelada')).toBeInTheDocument();
  });

  it('confirma la recogida de una aceptada', async () => {
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Lector: Luis Lector');
    await user.click(
      within(cardOf('Pedro Páramo')).getByRole('button', { name: /^Confirmar la recogida de / }),
    );
    const dialog = screen.getByRole('dialog', {
      name: '¿Confirmar la recogida de «Pedro Páramo»?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar recogida' }));
    expect(reservations.pickupReservation).toHaveBeenCalledWith('r2');
    expect(await screen.findByText('Recogida confirmada')).toBeInTheDocument();
  });

  it('con la librería suspendida solo permite confirmar recogidas', async () => {
    myStore.getMyStore.mockResolvedValue({
      ...STORE,
      status: 'suspended',
      suspension_reason: 'Revisión',
    });
    renderPage();
    expect(await screen.findByText('Tu librería está suspendida')).toBeInTheDocument();
    expect(screen.getByText(/Solo puedes confirmar las recogidas/)).toBeInTheDocument();
    await screen.findByText('Lector: Luis Lector');
    expect(
      screen.queryByRole('button', { name: /^Aceptar la reserva de / }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Rechazar la reserva de / }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Cancelar la reserva de / }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Confirmar la recogida de / })).toBeInTheDocument();
  });

  it('muestra un estado vacío sin reservas en el estado elegido', async () => {
    reservations.listStoreReservations.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('No hay reservas en este estado')).toBeInTheDocument();
  });
});
