// Cola de reportes de reseñas en la administración (T090; FR-048, US7 escenarios 3 a 6)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportsPage } from '../../../src/pages/admin/ReportsPage.jsx';
import { page } from '../../fixtures.js';

const service = vi.hoisted(() => ({
  listReports: vi.fn(),
  moderateReview: vi.fn(),
  dismissReport: vi.fn(),
}));
vi.mock('../../../src/services/moderationService.js', () => service);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../../src/services/configService.js', () => config);

const report = (overrides = {}, reviewOverrides = {}) => ({
  id: 'p1',
  reason: 'spam',
  description: null,
  status: 'pending',
  resolution: null,
  resolution_note: null,
  resolved_at: null,
  reporter: { name: 'Luis' },
  created_at: '2026-10-24T10:00:00Z',
  review: {
    id: 'r1',
    book_id: 'b1',
    author: { id: 'u1', name: 'Ana' },
    rating: 2,
    comment: 'Compra en mi web',
    status: 'visible',
    book: { id: 'b1', title: 'Aura' },
    ...reviewOverrides,
  },
  ...overrides,
});

function renderPage() {
  const router = createMemoryRouter([{ path: '/admin/reports', element: <ReportsPage /> }], {
    initialEntries: ['/admin/reports'],
  });
  render(<RouterProvider router={router} />);
}

describe('ReportsPage', () => {
  beforeEach(() => {
    config.getConfig.mockReset().mockResolvedValue({
      report_reasons: [{ code: 'spam', label: 'Spam o publicidad' }],
    });
    service.listReports.mockReset().mockResolvedValue(page([report()]));
    service.moderateReview.mockReset().mockResolvedValue(null);
    service.dismissReport.mockReset().mockResolvedValue(report({ status: 'resolved' }));
  });

  it('muestra el motivo, quién reporta y la reseña con su libro, y filtra por estado', async () => {
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText('Spam o publicidad')).toBeInTheDocument();
    expect(screen.getByText('Luis')).toBeInTheDocument();
    expect(screen.getByText('Compra en mi web')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aura' })).toHaveAttribute('href', '/books/b1');
    expect(screen.getByRole('img', { name: '2 de 5 estrellas' })).toBeInTheDocument();
    // H2: cada acción dice de qué reseña (y, al descartar, de qué reporte) es
    expect(
      screen.getByRole('button', { name: 'Ocultar reseña: la reseña de Ana sobre «Aura»' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Descartar el reporte de Luis sobre la reseña de Ana sobre «Aura»',
      }),
    ).toBeInTheDocument();
    expect(service.listReports).toHaveBeenCalledWith({ status: 'pending', page: 1 });
    await user.click(screen.getByRole('button', { name: 'Resueltos' }));
    expect(service.listReports).toHaveBeenLastCalledWith({ status: 'resolved', page: 1 });
  });

  it('oculta la reseña tras confirmarlo, con la nota', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Ocultar reseña: / }));
    const dialog = screen.getByRole('dialog', { name: '¿Ocultar esta reseña?' });
    await user.type(within(dialog).getByLabelText('Nota (opcional)'), ' Publicidad ');
    await user.click(within(dialog).getByRole('button', { name: 'Ocultar reseña' }));
    expect(service.moderateReview).toHaveBeenCalledWith('r1', 'hide', 'Publicidad');
    expect(await screen.findByText('Reseña ocultada')).toBeInTheDocument();
    expect(service.listReports).toHaveBeenCalledTimes(2);
  });

  it('la que ya borró su autor se elimina con el aviso de que no se puede deshacer', async () => {
    service.listReports.mockResolvedValue(page([report({}, { status: 'deleted', comment: null })]));
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Eliminar definitivamente: / }));
    const dialog = screen.getByRole('dialog', { name: '¿Eliminar esta reseña definitivamente?' });
    expect(within(dialog).getByText(/no se podrán recuperar/)).toBeInTheDocument();
  });

  it('elimina diciendo que se puede restaurar (V3), y descarta un reporte', async () => {
    renderPage();
    const user = userEvent.setup();
    expect(screen.getByRole('link', { name: 'Reseñas eliminadas' })).toHaveAttribute(
      'href',
      '/admin/reviews/removed',
    );
    await user.click(await screen.findByRole('button', { name: /^Eliminar reseña: / }));
    const dialog = screen.getByRole('dialog', { name: '¿Eliminar esta reseña?' });
    expect(within(dialog).getByText(/podrás restaurarla/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar reseña' }));
    expect(service.moderateReview).toHaveBeenCalledWith('r1', 'delete', '');

    await user.click(await screen.findByRole('button', { name: /^Descartar el reporte de / }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Descartar reporte' }),
    );
    expect(service.dismissReport).toHaveBeenCalledWith('p1', '');
  });

  it('una reseña oculta ofrece volver a mostrarla; una borrada por su autor no muestra su texto', async () => {
    service.listReports.mockResolvedValue(
      page([
        report({ id: 'p1' }, { status: 'hidden' }),
        report({ id: 'p2' }, { id: 'r2', status: 'deleted', comment: null }),
      ]),
    );
    renderPage();
    expect(await screen.findByRole('button', { name: /^Volver a mostrar: / })).toBeInTheDocument();
    expect(screen.getByText('Borrada por su autor')).toBeInTheDocument();
    expect(screen.getByText(/El autor borró esta reseña/)).toBeInTheDocument();
    // Solo la oculta se puede volver a mostrar; ninguna se puede ocultar
    expect(screen.getAllByRole('button', { name: /^Volver a mostrar: / })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Ocultar reseña: / })).not.toBeInTheDocument();
  });

  it('los resueltos muestran la decisión sin acciones', async () => {
    service.listReports.mockResolvedValue(
      page([
        report({
          status: 'resolved',
          resolution: 'dismissed',
          resolution_note: 'Infundado',
          resolved_at: '2026-10-24T12:00:00Z',
        }),
      ]),
    );
    renderPage();
    expect(await screen.findByText('Reporte descartado')).toBeInTheDocument();
    expect(screen.getByText(/Infundado/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Descartar el reporte de / }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ocultar reseña: / })).not.toBeInTheDocument();
  });

  it('desde un reporte resuelto se puede volver a mostrar o eliminar una reseña oculta (B1)', async () => {
    service.listReports.mockResolvedValue(
      page([
        report(
          { status: 'resolved', resolution: 'hidden', resolved_at: '2026-10-24T12:00:00Z' },
          { status: 'hidden' },
        ),
      ]),
    );
    service.moderateReview.mockResolvedValue({ id: 'r1', status: 'visible' });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Volver a mostrar: / }));
    expect(screen.getByRole('button', { name: /^Eliminar reseña: / })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Descartar el reporte de / }),
    ).not.toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: '¿Volver a mostrar esta reseña?' });
    await user.click(within(dialog).getByRole('button', { name: 'Volver a mostrar' }));
    expect(service.moderateReview).toHaveBeenCalledWith('r1', 'unhide', '');
  });
});
