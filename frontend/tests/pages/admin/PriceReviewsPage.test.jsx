// Revisión de precios altos en la administración (T111)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PriceReviewsPage } from '../../../src/pages/admin/PriceReviewsPage.jsx';
import { page } from '../../fixtures.js';

const service = vi.hoisted(() => ({
  listPriceReviews: vi.fn(),
  approvePriceReview: vi.fn(),
  rejectPriceReview: vi.fn(),
}));
vi.mock('../../../src/services/priceReviewsService.js', () => service);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../../src/services/configService.js', () => config);

const review = (overrides = {}) => ({
  id: 'r1',
  kind: 'offer',
  status: 'pending',
  store: { id: 's1', name: 'La Esquina' },
  book: { id: 'b1', title: 'Pedro Páramo' },
  requested_price_cents: 400000,
  previous_price_cents: 200000,
  rejection_reason: null,
  decided_at: null,
  created_at: '2026-10-24T10:00:00Z',
  ...overrides,
});

function renderPage() {
  const router = createMemoryRouter([{ path: '/admin/prices', element: <PriceReviewsPage /> }], {
    initialEntries: ['/admin/prices'],
  });
  render(<RouterProvider router={router} />);
}

describe('PriceReviewsPage', () => {
  beforeEach(() => {
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
    service.listPriceReviews.mockReset().mockResolvedValue(
      page([
        review(),
        review({
          id: 'r2',
          kind: 'reference',
          book: { id: 'b2', title: 'El llano en llamas' },
          requested_price_cents: 500000,
          previous_price_cents: null,
        }),
      ]),
    );
    service.approvePriceReview.mockReset().mockResolvedValue(review({ status: 'approved' }));
    service.rejectPriceReview.mockReset().mockResolvedValue(review({ status: 'rejected' }));
  });

  it('lista la cola con el tipo, la librería y los precios, y filtra por estado', async () => {
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText('Subida de precio de una oferta')).toBeInTheDocument();
    expect(screen.getByText('Precio de referencia de un libro propuesto')).toBeInTheDocument();
    expect(screen.getByText('$4,000.00')).toBeInTheDocument();
    expect(screen.getByText(/ahora \$2,000\.00/)).toBeInTheDocument();
    expect(screen.getAllByText('La Esquina')).toHaveLength(2);
    expect(service.listPriceReviews).toHaveBeenCalledWith({ status: 'pending', page: 1 });
    // H2: cada botón dice de qué libro y librería es
    expect(
      screen.getByRole('button', { name: 'Aprobar el precio de Pedro Páramo en La Esquina' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rechazadas' }));
    expect(service.listPriceReviews).toHaveBeenLastCalledWith({ status: 'rejected', page: 1 });
  });

  it('aprueba tras confirmarlo', async () => {
    renderPage();
    const user = userEvent.setup();
    const [approve] = await screen.findAllByRole('button', { name: /^Aprobar el precio de / });
    await user.click(approve);
    const dialog = screen.getByRole('dialog', {
      name: '¿Aprobar $4,000.00 para «Pedro Páramo»?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Aprobar precio' }));
    expect(service.approvePriceReview).toHaveBeenCalledWith('r1');
    expect(await screen.findByText('Precio aprobado')).toBeInTheDocument();
  });

  it('el rechazo exige el motivo y lo envía a la librería', async () => {
    renderPage();
    const user = userEvent.setup();
    const [reject] = await screen.findAllByRole('button', { name: /^Rechazar el precio de / });
    await user.click(reject);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar precio' }));
    expect(within(dialog).getByText('Explica el motivo del rechazo')).toBeInTheDocument();
    expect(service.rejectPriceReview).not.toHaveBeenCalled();

    await user.type(
      within(dialog).getByLabelText(/Motivo y detalles del rechazo/),
      '  Muy por encima del resto  ',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar precio' }));
    expect(service.rejectPriceReview).toHaveBeenCalledWith('r1', 'Muy por encima del resto');
    expect(await screen.findByText('Precio rechazado')).toBeInTheDocument();
  });
});
