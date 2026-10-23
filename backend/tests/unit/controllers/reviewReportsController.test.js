// reviewReportsController con Review y ReviewReport mockeados (principio VI; T077)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Review.js', () => ({ Review: { findOne: vi.fn() } }));
vi.mock('../../../src/models/ReviewReport.js', () => ({
  ReviewReport: { exists: vi.fn(), create: vi.fn() },
}));

const { Review } = await import('../../../src/models/Review.js');
const { ReviewReport } = await import('../../../src/models/ReviewReport.js');
const { createReport } = await import('../../../src/controllers/reviewReportsController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};
const req = {
  user: { _id: 'u2', role: 'user' },
  validated: { params: { id: 'r1' }, body: { reason: 'spam', description: null } },
};
const foundReview = (value) => Review.findOne.mockReturnValue({ lean: async () => value });

beforeEach(() => vi.clearAllMocks());

describe('createReport', () => {
  it('responde 404 si la reseña no existe o no es visible', async () => {
    foundReview(null);
    await expect(createReport(req, mockRes())).rejects.toMatchObject({ status: 404 });
    expect(Review.findOne.mock.calls[0][0]).toEqual({ _id: 'r1', status: 'visible' });
  });

  it('impide reportar la reseña propia', async () => {
    foundReview({ _id: 'r1', user_id: 'u2' });
    await expect(createReport(req, mockRes())).rejects.toMatchObject({
      status: 400,
      code: 'OWN_REVIEW',
    });
    expect(ReviewReport.create).not.toHaveBeenCalled();
  });

  it('responde 409 si ya la había reportado', async () => {
    foundReview({ _id: 'r1', user_id: 'u1' });
    ReviewReport.exists.mockResolvedValue({ _id: 'rep1' });
    await expect(createReport(req, mockRes())).rejects.toMatchObject({
      status: 409,
      code: 'ALREADY_REPORTED',
    });
  });

  it('traduce el índice único (peticiones simultáneas) a 409 y deja pasar otros errores', async () => {
    foundReview({ _id: 'r1', user_id: 'u1' });
    ReviewReport.exists.mockResolvedValue(null);
    ReviewReport.create.mockRejectedValueOnce({ code: 11000 });
    await expect(createReport(req, mockRes())).rejects.toMatchObject({ code: 'ALREADY_REPORTED' });
    ReviewReport.create.mockRejectedValueOnce(new Error('sin conexión'));
    await expect(createReport(req, mockRes())).rejects.toThrow('sin conexión');
  });

  it('crea el reporte pendiente a nombre de la sesión y responde 201', async () => {
    foundReview({ _id: 'r1', user_id: 'u1' });
    ReviewReport.exists.mockResolvedValue(null);
    ReviewReport.create.mockResolvedValue({
      _id: 'rep1',
      review_id: 'r1',
      reason: 'spam',
      description: null,
      status: 'pending',
      created_at: new Date('2026-10-22'),
    });
    const res = mockRes();
    await createReport(req, res);
    expect(ReviewReport.create).toHaveBeenCalledWith({
      reason: 'spam',
      description: null,
      review_id: 'r1',
      reporter_id: 'u2',
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      id: 'rep1',
      review_id: 'r1',
      status: 'pending',
    });
  });
});
