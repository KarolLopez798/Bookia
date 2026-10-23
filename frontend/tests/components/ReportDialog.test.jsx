import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportDialog } from '../../src/components/ReportDialog.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const config = vi.hoisted(() => ({ getConfig: vi.fn() }));
const reviews = vi.hoisted(() => ({ reportReview: vi.fn() }));
vi.mock('../../src/services/configService.js', () => config);
vi.mock('../../src/services/reviewsService.js', () => reviews);

const REASONS = [
  { code: 'harassment', label: 'Insultos o acoso' },
  { code: 'spam', label: 'Spam o publicidad' },
  { code: 'other', label: 'Otro' },
];
const REVIEW = { id: 'r1', author: { id: 'u9', name: 'Luis' } };

function renderDialog() {
  const onClose = vi.fn();
  const onReported = vi.fn();
  render(<ReportDialog review={REVIEW} onClose={onClose} onReported={onReported} />);
  return { onClose, onReported };
}

describe('ReportDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.getConfig.mockResolvedValue({ currency: 'MXN', report_reasons: REASONS });
    reviews.reportReview.mockResolvedValue({ id: 'rep1', status: 'pending' });
  });

  it('ofrece los motivos de GET /config y envía el elegido', async () => {
    const { onReported } = renderDialog();
    const user = userEvent.setup();
    const dialog = screen.getByRole('dialog', { name: 'Reportar reseña' });
    expect(within(dialog).getByText(/Reseña de Luis/)).toBeInTheDocument();

    await user.click(await within(dialog).findByRole('radio', { name: 'Spam o publicidad' }));
    expect(within(dialog).queryByLabelText('Describe el motivo')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enviar reporte' }));

    expect(reviews.reportReview).toHaveBeenCalledWith('r1', {
      reason: 'spam',
      description: undefined,
    });
    expect(onReported).toHaveBeenCalled();
  });

  it('exige elegir un motivo y, con «Otro», describirlo', async () => {
    renderDialog();
    const user = userEvent.setup();
    const send = await screen.findByRole('button', { name: 'Enviar reporte' });
    await screen.findByRole('radio', { name: 'Otro' });

    await user.click(send);
    expect(screen.getByText('Elige un motivo')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Otro' }));
    await user.click(send);
    expect(screen.getByText('Describe el motivo del reporte')).toBeInTheDocument();
    expect(reviews.reportReview).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Describe el motivo'), '  Suplanta a otra persona ');
    await user.click(send);
    expect(reviews.reportReview).toHaveBeenCalledWith('r1', {
      reason: 'other',
      description: 'Suplanta a otra persona',
    });
  });

  it('muestra el 409 de un reporte repetido sin cerrar el diálogo', async () => {
    reviews.reportReview.mockRejectedValue(
      new ApiError({ status: 409, code: 'ALREADY_REPORTED', message: 'Ya reportaste esta reseña' }),
    );
    const { onReported } = renderDialog();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Insultos o acoso' }));
    await user.click(screen.getByRole('button', { name: 'Enviar reporte' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya reportaste esta reseña');
    expect(onReported).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Cancelar y Esc cierran sin enviar; si no hay motivos, no se puede enviar', async () => {
    config.getConfig.mockRejectedValue(new Error('sin conexión'));
    const { onClose } = renderDialog();
    const user = userEvent.setup();
    expect(await screen.findByText('No se pudieron cargar los motivos de reporte.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Enviar reporte' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(reviews.reportReview).not.toHaveBeenCalled();
  });
});
