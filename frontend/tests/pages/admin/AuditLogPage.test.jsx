// Registro de acciones en la administración (T090; FR-053, US8 escenario 6)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditLogPage } from '../../../src/pages/admin/AuditLogPage.jsx';
import { page } from '../../fixtures.js';

const service = vi.hoisted(() => ({ listAuditLogs: vi.fn() }));
vi.mock('../../../src/services/auditLogsService.js', () => service);

const entry = (overrides = {}) => ({
  id: 'e1',
  action: 'suspend',
  entity_type: 'store',
  entity_id: 's1',
  entity_label: 'La Esquina',
  user: { id: 'a1', name: 'Admin Uno' },
  created_at: '2026-10-24T10:00:00Z',
  before: { status: 'active' },
  after: { status: 'suspended' },
  ...overrides,
});

function renderPage() {
  const router = createMemoryRouter([{ path: '/admin/audit', element: <AuditLogPage /> }], {
    initialEntries: ['/admin/audit'],
  });
  render(<RouterProvider router={router} />);
  return router;
}

describe('AuditLogPage', () => {
  beforeEach(() => {
    service.listAuditLogs.mockReset().mockResolvedValue(
      page([
        entry(),
        entry({
          id: 'e2',
          action: 'status_change',
          entity_type: 'reservation',
          entity_label: 'Aura @ La Esquina',
          user: null,
          before: null,
          after: null,
        }),
      ]),
    );
  });

  it('muestra cada acción con su texto, el objeto, el actor o el sistema y la fecha', async () => {
    renderPage();
    const list = await screen.findByRole('list', { name: 'Acciones registradas' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(within(first).getByText('Suspensión')).toBeInTheDocument();
    expect(within(first).getByText('Librería')).toBeInTheDocument();
    expect(within(first).getByText('La Esquina')).toBeInTheDocument();
    expect(within(first).getByText('Admin Uno')).toBeInTheDocument();
    expect(within(second).getByText(/el sistema/)).toBeInTheDocument();
    expect(within(second).queryByText('Ver detalle')).not.toBeInTheDocument();
    expect(service.listAuditLogs).toHaveBeenCalledWith({ entityType: '', page: 1 });
  });

  it('despliega el antes y el después', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByText('Ver detalle'));
    expect(screen.getByText(/"status": "suspended"/)).toBeVisible();
  });

  it('filtra por tipo de objeto en la URL', async () => {
    const router = renderPage();
    const user = userEvent.setup();
    await screen.findByText('La Esquina');
    await user.selectOptions(screen.getByLabelText('Tipo de objeto'), 'review');
    expect(router.state.location.search).toBe('?entity_type=review');
    expect(service.listAuditLogs).toHaveBeenLastCalledWith({ entityType: 'review', page: 1 });
  });

  it('sin entradas muestra el estado vacío', async () => {
    service.listAuditLogs.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('No hay acciones registradas de este tipo')).toBeInTheDocument();
  });
});
