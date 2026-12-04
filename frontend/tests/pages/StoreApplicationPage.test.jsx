// Solicitud de cuenta de librería del lector (T043, FR-019)
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreApplicationPage } from '../../src/pages/StoreApplicationPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const service = vi.hoisted(() => ({ createApplication: vi.fn(), listMyApplications: vi.fn() }));
vi.mock('../../src/services/storeApplicationsService.js', () => service);
const session = vi.hoisted(() => ({ user: null }));
vi.mock('../../src/hooks/useAuth.js', () => ({ useAuth: () => session }));

const application = (overrides = {}) => ({
  id: 'a1',
  store_name: 'La Esquina',
  status: 'pending',
  rejection_reason: null,
  created_at: '2026-10-22T18:00:00Z',
  ...overrides,
});

function renderPage() {
  const router = createMemoryRouter(
    [{ path: '/me/storeApplication', element: <StoreApplicationPage /> }],
    { initialEntries: ['/me/storeApplication'] },
  );
  render(<RouterProvider router={router} />);
}

async function fillForm(user) {
  await user.type(await screen.findByLabelText('Nombre de la librería *'), 'La Esquina');
  await user.type(screen.getByLabelText('Dirección *'), 'Centro, Huauchinango');
  await user.type(screen.getByLabelText('Horario *'), 'L–V 9–19');
  await user.type(screen.getByLabelText('Teléfono *'), '776 000 0000');
}

it('con el correo sin confirmar no muestra el formulario (V3)', async () => {
  session.user = { id: 'u1', role: 'user', email_verified: false };
  service.listMyApplications.mockResolvedValue([]);
  renderPage();
  expect(await screen.findByText(/Confirma tu correo para solicitar/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Enviar solicitud' })).not.toBeInTheDocument();
});

describe('StoreApplicationPage', () => {
  beforeEach(() => {
    session.user = { id: 'u1', role: 'user', email_verified: true };
    service.listMyApplications.mockReset().mockResolvedValue([]);
    service.createApplication.mockReset().mockResolvedValue(application());
  });

  it('envía la solicitud y muestra su estado pendiente', async () => {
    service.listMyApplications.mockResolvedValueOnce([]).mockResolvedValueOnce([application()]);
    renderPage();
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(service.createApplication).toHaveBeenCalledWith({
      store_name: 'La Esquina',
      address: 'Centro, Huauchinango',
      opening_hours: 'L–V 9–19',
      phone: '776 000 0000',
    });
    expect(await screen.findByText('Pendiente de revisión')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar solicitud' })).not.toBeInTheDocument();
  });

  it('valida los campos obligatorios antes de enviar', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Enviar solicitud' }));
    expect(service.createApplication).not.toHaveBeenCalled();
    expect(screen.getAllByText('Es obligatorio')).toHaveLength(4);
  });

  it('muestra el motivo de un rechazo y permite enviar otra solicitud', async () => {
    service.listMyApplications.mockResolvedValue([
      application({ status: 'rejected', rejection_reason: 'Falta el comprobante' }),
    ]);
    renderPage();
    expect(await screen.findByText('Rechazada')).toBeInTheDocument();
    expect(screen.getByText('Falta el comprobante')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar solicitud' })).toBeInTheDocument();
  });

  it('muestra el error de la API si ya hay una pendiente', async () => {
    service.createApplication.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'APPLICATION_PENDING',
        message: 'Ya tienes una solicitud pendiente',
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(await screen.findByText('Ya tienes una solicitud pendiente')).toBeInTheDocument();
  });
});
