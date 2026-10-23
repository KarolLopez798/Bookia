// Administración de librerías en V2 (T053, FR-025; casos de V1 adaptados, T105)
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
  assignStoreOwner: vi.fn(),
  suspendStore: vi.fn(),
  activateStore: vi.fn(),
}));
const applications = vi.hoisted(() => ({ listApplications: vi.fn() }));
vi.mock('../../src/services/storesService.js', () => stores);
vi.mock('../../src/services/storeApplicationsService.js', () => applications);

const CENTRO = {
  id: 's1',
  name: 'Librería Demo Centro',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00; S 10:00–14:00',
  phone: null,
  status: 'active',
  owner: null,
  books: 4,
};
const ESQUINA = {
  ...CENTRO,
  id: 's2',
  name: 'La Esquina',
  phone: '776 000 0000',
  status: 'suspended',
  owner: { id: 'u1', name: 'Ana Pérez', email: 'ana@ejemplo.com' },
  books: 1,
};

function renderPage(path = '/admin/stores') {
  const router = createMemoryRouter([{ path: '/admin/stores', element: <AdminStoresPage /> }], {
    initialEntries: [path],
  });
  render(<RouterProvider router={router} />);
  return router;
}

describe('AdminStoresPage', () => {
  beforeEach(() => {
    stores.listStores.mockReset().mockResolvedValue(page([CENTRO, ESQUINA]));
    stores.getStoreDeletionImpact
      .mockReset()
      .mockResolvedValue({ books: 4, active_reservations: 0 });
    stores.deleteStore.mockReset().mockResolvedValue(null);
    stores.assignStoreOwner.mockReset().mockResolvedValue({ ...CENTRO, owner: { id: 'u9' } });
    applications.listApplications.mockReset().mockResolvedValue(
      page([
        {
          id: 'a1',
          store_name: 'Mi librería',
          status: 'pending',
          user: { id: 'u9', name: 'Luis Gómez', email: 'luis@ejemplo.com' },
        },
      ]),
    );
  });

  it('muestra estado, propietario y libros de cada librería, sin alta ni edición', async () => {
    renderPage();
    const centro = (await screen.findByRole('heading', { name: 'Librería Demo Centro' })).closest(
      'li',
    );
    expect(within(centro).getByText('Sin propietario (tienda de V1)')).toBeInTheDocument();
    expect(within(centro).getByText('Activa')).toBeInTheDocument();
    expect(within(centro).getByText('4 libros en inventario')).toBeInTheDocument();
    const esquina = screen.getByRole('heading', { name: 'La Esquina' }).closest('li');
    expect(within(esquina).getByText('Ana Pérez · ana@ejemplo.com')).toBeInTheDocument();
    expect(within(esquina).getByText('Suspendida')).toBeInTheDocument();
    expect(within(esquina).queryByRole('button', { name: /Asignar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Nuevo|Editar|Inventario/ })).not.toBeInTheDocument();
  });

  it('filtra las tiendas sin propietario', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText('Solo las tiendas sin propietario'));
    expect(stores.listStores).toHaveBeenLastCalledWith({ page: 1, owner: 'none' });
  });

  it('asigna un propietario elegido entre los lectores con solicitud pendiente', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Asignar propietario a Librería Demo Centro' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Asignar «Librería Demo Centro»' });
    const confirm = within(dialog).getByRole('button', { name: 'Asignar propietario' });
    expect(confirm).toBeDisabled();
    await user.click(await within(dialog).findByLabelText(/Luis Gómez/));
    await user.click(confirm);
    expect(applications.listApplications).toHaveBeenCalledWith({ status: 'pending' });
    expect(stores.assignStoreOwner).toHaveBeenCalledWith('s1', 'u9');
    expect(await screen.findByText('Propietario asignado')).toBeInTheDocument();
  });

  it('pide confirmación con las ofertas afectadas y retira el establecimiento', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Retirar La Esquina' }));
    const dialog = screen.getByRole('dialog', { name: '¿Retirar «La Esquina»?' });
    expect(
      await within(dialog).findByText('Se retirarán 4 ofertas de este establecimiento.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/la cuenta propietaria vuelve a ser de lector/),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Retirar establecimiento' }));
    expect(stores.deleteStore).toHaveBeenCalledWith('s2');
    expect(await screen.findByText('Establecimiento retirado')).toBeInTheDocument();
    expect(stores.listStores).toHaveBeenCalledTimes(2);
  });

  it('suspende con un motivo y avisa de las reservas pendientes que se rechazarán (M4)', async () => {
    stores.getStoreDeletionImpact.mockResolvedValue({
      books: 4,
      active_reservations: 3,
      pending_reservations: 2,
    });
    stores.suspendStore.mockResolvedValue({ ...CENTRO, status: 'suspended' });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Suspender Librería Demo Centro' }));
    const dialog = screen.getByRole('dialog', { name: '¿Suspender «Librería Demo Centro»?' });
    expect(
      await within(dialog).findByText(
        'Se rechazarán 2 reservas pendientes y se avisará a los lectores.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Las reservas aceptadas siguen vigentes/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Suspender librería' }));
    expect(stores.suspendStore).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Indica el motivo de la suspensión')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Motivo de la suspensión *'), 'Revisión');
    await user.click(within(dialog).getByRole('button', { name: 'Suspender librería' }));
    expect(stores.suspendStore).toHaveBeenCalledWith('s1', 'Revisión');
    expect(await screen.findByText('Librería suspendida')).toBeInTheDocument();
    expect(stores.listStores).toHaveBeenCalledTimes(2);
  });

  it('activa una librería suspendida tras confirmarlo (M4)', async () => {
    stores.activateStore.mockResolvedValue({ ...ESQUINA, status: 'active' });
    renderPage();
    const user = userEvent.setup();
    expect(
      await screen.findByRole('button', { name: 'Suspender Librería Demo Centro' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Activar Librería Demo Centro' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Activar La Esquina' }));
    const dialog = screen.getByRole('dialog', { name: '¿Activar «La Esquina»?' });
    await user.click(within(dialog).getByRole('button', { name: 'Activar librería' }));
    expect(stores.activateStore).toHaveBeenCalledWith('s2');
    expect(await screen.findByText('Librería activada')).toBeInTheDocument();
  });

  it('el impacto de retirar incluye las reservas activas que se cancelarán (M4)', async () => {
    stores.getStoreDeletionImpact.mockResolvedValue({
      books: 1,
      active_reservations: 1,
      pending_reservations: 0,
    });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Retirar La Esquina' }));
    const dialog = screen.getByRole('dialog', { name: '¿Retirar «La Esquina»?' });
    expect(
      await within(dialog).findByText('Se cancelará 1 reserva activa y se avisará al lector.'),
    ).toBeInTheDocument();
  });

  it('muestra un estado vacío sin librerías', async () => {
    stores.listStores.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('Todavía no hay librerías')).toBeInTheDocument();
  });
});
