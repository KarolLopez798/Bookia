// moderationController con el servicio y los modelos mockeados (T090)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: vi.fn((work) => work('session')),
}));
vi.mock('../../../src/services/moderationService.js', () => ({
  moderateReview: vi.fn(),
  dismissReport: vi.fn(),
}));
vi.mock('../../../src/models/Review.js', () => ({ Review: { findById: vi.fn() } }));
vi.mock('../../../src/models/ReviewReport.js', () => ({ ReviewReport: { findById: vi.fn() } }));

const { moderateReview, dismissReport } =
  await import('../../../src/services/moderationService.js');
const { Review } = await import('../../../src/models/Review.js');
const { ReviewReport } = await import('../../../src/models/ReviewReport.js');
const { moderate, dismiss } = await import('../../../src/controllers/moderationController.js');

const populated = (value) => ({ populate: () => ({ lean: async () => value }) });
const response = () => {
  const res = { json: vi.fn(), end: vi.fn() };
  res.status = vi.fn(() => res);
  return res;
};
const req = (body) => ({ user: { _id: 'admin' }, validated: { params: { id: 'r1' }, body } });

const REVIEW = {
  _id: 'r1',
  book_id: { _id: 'b1', title: 'Aura' },
  user_id: 'u1',
  author_name: 'Ana',
  rating: 4,
  comment: 'Bien',
  status: 'hidden',
  created_at: new Date('2026-10-01'),
};

beforeEach(() => vi.clearAllMocks());

describe('moderationController', () => {
  it('moderate pasa la acción y la nota al servicio y responde con la reseña', async () => {
    moderateReview.mockResolvedValue({ _id: 'r1' });
    Review.findById.mockReturnValue(populated(REVIEW));
    const res = response();
    await moderate(req({ action: 'hide', note: 'Spam' }), res);
    expect(moderateReview).toHaveBeenCalledWith('r1', 'hide', 'Spam', 'admin', 'session');
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', status: 'hidden', book: { id: 'b1', title: 'Aura' } }),
    );
  });

  it('moderate responde 204 cuando la reseña se elimina', async () => {
    moderateReview.mockResolvedValue(null);
    const res = response();
    await moderate(req({ action: 'delete' }), res);
    expect(res.status).toHaveBeenCalledWith(204);
    expect(Review.findById).not.toHaveBeenCalled();
  });

  it('dismiss responde con el reporte resuelto', async () => {
    dismissReport.mockResolvedValue({ _id: 'p1' });
    ReviewReport.findById.mockReturnValue(
      populated({
        _id: 'p1',
        reason: 'spam',
        status: 'resolved',
        resolution: 'dismissed',
        reporter_id: { _id: 'u2', name: 'Luis' },
        review_id: REVIEW,
        created_at: new Date('2026-10-02'),
      }),
    );
    const res = response();
    await dismiss(req({ note: 'Infundado' }), res);
    expect(dismissReport).toHaveBeenCalledWith('r1', 'Infundado', 'admin', 'session');
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p1', resolution: 'dismissed', reporter: { name: 'Luis' } }),
    );
  });
});
