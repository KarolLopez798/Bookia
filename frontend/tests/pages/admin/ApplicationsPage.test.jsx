// Solicitudes de librería en la administración (T043, FR-020)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationsPage } from '../../../src/pages/admin/ApplicationsPage.jsx';
import { page } from '../../fixtures.js';

const service = vi.hoisted(() => ({
  listApplications: vi.fn(),
  approveApplication: vi.fn(),
  rejectApplication: vi.fn(),
}));
vi.mock('../../../src/services/storeApplicationsService.js', () => service);

const PENDING = {
  id: 'a1',
  store_name: 'La Esquina',
  address: 'Centro, Huauchinango',
  opening_hours: 'L–V 9–19',
  phone: '776 000 0000',
  message: 'Librería familiar',
  status: 'pending',
  rejection_reason: null,
  created_at: '2026-10-22T18:00:00Z',
  user: { id: 'u1', name: 'Ana Pérez', email: 'ana@ejemplo.com' },
};

function renderPage() {
  const router = createMemoryRouter(
    [{ path: '/admin/applications', element: <ApplicationsPage /> }],
    {
      initialEntries: ['/admin/applications'],
    },
  );
  render(<RouterProvider router={router} />);
}

describe('ApplicationsPage', () => {
  beforeEach(() => {
    service.listApplications.mockReset().mockResolvedValue(page([PENDING]));
    service.approveApplication.mockReset().mockResolvedValue({ ...PENDING, status: 'approved' });
    service.rejectApplication.mockReset().mockResolvedValue({ ...PENDING, status: 'rejected' });
  });

  it('lista las pendientes con los datos del solicitante y filtra por estado', async () => {
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText(/ana@ejemplo.com/)).toBeInTheDocument();
    expect(service.listApplications).toHaveBeenCalledWith({ status: 'pending', page: 1 });
    await user.click(screen.getByRole('button', { name: 'Rechazadas' }));
    expect(service.listApplications).toHaveBeenLastCalledWith({ status: 'rejected', page: 1 });
  });

  it('aprueba tras confirmarlo', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Aprobar la solicitud de La Esquina' }),
    );
    const dialog = screen.getByRole('dialog', { name: '¿Aprobar «La Esquina»?' });
    await user.click(within(dialog).getByRole('button', { name: 'Aprobar solicitud' }));
    expect(service.approveApplication).toHaveBeenCalledWith('a1');
    expect(await screen.findByText('Solicitud aprobada')).toBeInTheDocument();
  });

  it('exige un motivo para rechazar', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Rechazar la solicitud de La Esquina' }),
    );
    const dialog = screen.getByRole('dialog', { name: '¿Rechazar «La Esquina»?' });
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar solicitud' }));
    expect(service.rejectApplication).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Indica el motivo del rechazo')).toBeInTheDocument();
    await user.type(
      within(dialog).getByLabelText('Motivo del rechazo *'),
      'Falta el teléfono fijo',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar solicitud' }));
    expect(service.rejectApplication).toHaveBeenCalledWith('a1', 'Falta el teléfono fijo');
    expect(await screen.findByText('Solicitud rechazada')).toBeInTheDocument();
  });
});
