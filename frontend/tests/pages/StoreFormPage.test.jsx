import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreFormPage } from '../../src/pages/admin/StoreFormPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const stores = vi.hoisted(() => ({
  getStore: vi.fn(),
  createStore: vi.fn(),
  updateStore: vi.fn(),
}));
vi.mock('../../src/services/storesService.js', () => stores);

const STORE = {
  id: 's1',
  name: 'Librería Demo Centro',
  address: 'Dirección de ejemplo 1, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–V 9:00–19:00',
  phone: '776 000 0000',
};

function StoresList() {
  const location = useLocation();
  return <p>Lista: {location.state?.toast}</p>;
}

function renderAt(entry) {
  const router = createMemoryRouter(
    [
      { path: '/admin/stores', element: <StoresList /> },
      { path: '/admin/stores/new', element: <StoreFormPage /> },
      { path: '/admin/stores/:id/edit', element: <StoreFormPage /> },
    ],
    { initialEntries: [entry] },
  );
  render(<RouterProvider router={router} />);
}

describe('StoreFormPage', () => {
  beforeEach(() => {
    stores.getStore.mockReset().mockResolvedValue(STORE);
    stores.createStore.mockReset().mockResolvedValue(STORE);
    stores.updateStore.mockReset().mockResolvedValue(STORE);
  });

  it('crea un establecimiento y vuelve a la lista con el aviso', async () => {
    renderAt('/admin/stores/new');
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Nombre *'), 'Librería X');
    await user.type(screen.getByLabelText('Dirección *'), 'Calle 1, Centro, Huauchinango');
    await user.type(screen.getByLabelText('Horario *'), 'L–V 9–19');
    await user.click(screen.getByRole('button', { name: 'Guardar establecimiento' }));

    expect(stores.createStore).toHaveBeenCalledWith({
      name: 'Librería X',
      address: 'Calle 1, Centro, Huauchinango',
      opening_hours: 'L–V 9–19',
    });
    expect(await screen.findByText('Lista: Establecimiento guardado')).toBeInTheDocument();
  });

  it('valida en el cliente los obligatorios y el teléfono', async () => {
    renderAt('/admin/stores/new');
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Teléfono'), '776 00 abc');
    await user.click(screen.getByRole('button', { name: 'Guardar establecimiento' }));

    expect(stores.createStore).not.toHaveBeenCalled();
    expect(screen.getAllByText('Es obligatorio')).toHaveLength(3);
    expect(
      screen.getByText('El teléfono solo admite dígitos, espacios, +, - y paréntesis'),
    ).toBeInTheDocument();
  });

  it('edita y al vaciar el teléfono envía phone: null', async () => {
    renderAt('/admin/stores/s1/edit');
    const user = userEvent.setup();

    expect(await screen.findByLabelText('Teléfono')).toHaveValue('776 000 0000');
    await user.clear(screen.getByLabelText('Teléfono'));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(stores.updateStore).toHaveBeenCalledWith('s1', expect.objectContaining({ phone: null }));
  });

  it('muestra los errores de la API en su campo', async () => {
    stores.createStore.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Datos no válidos',
        details: [{ field: 'name', message: 'Demasiado largo' }],
      }),
    );
    renderAt('/admin/stores/new');
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Nombre *'), 'X');
    await user.type(screen.getByLabelText('Dirección *'), 'Y');
    await user.type(screen.getByLabelText('Horario *'), 'Z');
    await user.click(screen.getByRole('button', { name: 'Guardar establecimiento' }));

    expect(await screen.findByText('Demasiado largo')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre *')).toHaveAttribute('aria-invalid', 'true');
  });

  it('muestra la página 404 si el establecimiento no existe', async () => {
    stores.getStore.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Establecimiento no encontrado' }),
    );
    renderAt('/admin/stores/s404/edit');

    expect(
      await screen.findByRole('heading', { name: 'No encontramos esta página' }),
    ).toBeInTheDocument();
  });
});
