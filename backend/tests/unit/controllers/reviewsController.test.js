// reviewsController con los modelos y servicios mockeados (principio VI; T077)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Book.js', () => ({ Book: { exists: vi.fn() } }));
vi.mock('../../../src/models/Review.js', () => ({
  RECOVERY_MS: 1000,
  Review: { create: vi.fn(), findOne: vi.fn() },
}));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));
vi.mock('../../../src/services/ratingService.js', () => ({
  recomputeBookRating: vi.fn(),
  currentReviewIds: vi.fn(async () => new Set()),
}));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));

const { Book } = await import('../../../src/models/Book.js');
const { Review } = await import('../../../src/models/Review.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const { currentReviewIds, recomputeBookRating } =
  await import('../../../src/services/ratingService.js');
const { createReview, deleteReview, listBookReviews, listMyReviews, updateReview } =
  await import('../../../src/controllers/reviewsController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
const reader = { _id: 'u1', name: 'Ana', role: 'user' };
const exists = (value) => ({ session: vi.fn(async () => value) });
const reviewDoc = (overrides = {}) => ({
  _id: 'r1',
  book_id: 'b1',
  user_id: 'u1',
  author_name: 'Ana',
  rating: 4,
  comment: 'Bien',
  status: 'visible',
  created_at: new Date('2026-10-01'),
  edited_at: null,
  set: vi.fn(),
  save: vi.fn(),
  ...overrides,
});
const page = (items) => ({ items, page: 1, limit: 20, total: items.length, total_pages: 1 });

beforeEach(() => vi.clearAllMocks());

describe('createReview', () => {
  it('publica con el nombre de la sesión, recalcula y responde 201 como vigente', async () => {
    Book.exists.mockReturnValue(exists({ _id: 'b1' }));
    Review.create.mockResolvedValue([reviewDoc()]);
    const res = mockRes();
    await createReview(
      { user: reader, validated: { params: { id: 'b1' }, body: { rating: 4, comment: 'Bien' } } },
      res,
    );
    expect(Review.create.mock.calls[0][0][0]).toEqual({
      rating: 4,
      comment: 'Bien',
      book_id: 'b1',
      user_id: 'u1',
      author_name: 'Ana',
    });
    expect(recomputeBookRating).toHaveBeenCalledWith('b1', 'session');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      author: { id: 'u1', name: 'Ana' },
      is_current: true,
    });
  });

  it('responde 404 si el libro no existe', async () => {
    Book.exists.mockReturnValue(exists(null));
    await expect(
      createReview(
        { user: reader, validated: { params: { id: 'b9' }, body: { rating: 4, comment: 'x' } } },
        mockRes(),
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(Review.create).not.toHaveBeenCalled();
  });
});

describe('updateReview y deleteReview', () => {
  const ownReq = (body) => ({ user: reader, validated: { params: { id: 'r1' }, body } });

  it('solo busca entre las reseñas propias visibles u ocultas', async () => {
    Review.findOne.mockReturnValue({ session: async () => null });
    await expect(updateReview(ownReq({ rating: 2 }), mockRes())).rejects.toMatchObject({
      status: 404,
    });
    await expect(deleteReview(ownReq(), mockRes())).rejects.toMatchObject({ status: 404 });
    const [filter] = Review.findOne.mock.calls[0];
    expect(filter).toMatchObject({ _id: 'r1', user_id: 'u1' });
    expect(filter.status).toMatchObject({ $in: ['visible', 'hidden'] });
    expect(recomputeBookRating).not.toHaveBeenCalled();
  });

  it('editar marca la fecha de edición, recalcula y dice si sigue vigente', async () => {
    const doc = reviewDoc();
    Review.findOne.mockReturnValue({ session: async () => doc });
    currentReviewIds.mockResolvedValue(new Set(['r1']));
    const res = mockRes();
    await updateReview(ownReq({ rating: 2 }), res);
    expect(doc.set.mock.calls[0][0]).toMatchObject({ rating: 2 });
    expect(doc.set.mock.calls[0][0].edited_at).toBeInstanceOf(Date);
    expect(doc.save).toHaveBeenCalledWith({ session: 'session' });
    expect(recomputeBookRating).toHaveBeenCalledWith('b1', 'session');
    expect(res.json.mock.calls[0][0].is_current).toBe(true);
  });

  it('borrar es lógico, recalcula y responde 204', async () => {
    const doc = reviewDoc();
    Review.findOne.mockReturnValue({ session: async () => doc });
    const res = mockRes();
    await deleteReview(ownReq(), res);
    expect(doc.status).toBe('deleted');
    expect(doc.save).toHaveBeenCalledWith({ session: 'session' });
    expect(recomputeBookRating).toHaveBeenCalledWith('b1', 'session');
    expect(res.status).toHaveBeenCalledWith(204);
  });
});

describe('listados', () => {
  it('listBookReviews muestra solo las visibles y marca la vigente de cada lector', async () => {
    Book.exists.mockReturnValue(exists({ _id: 'b1' }));
    paginate.mockResolvedValue(page([reviewDoc({ _id: 'r2' }), reviewDoc()]));
    currentReviewIds.mockResolvedValue(new Set(['r2']));
    const res = mockRes();
    await listBookReviews({ validated: { params: { id: 'b1' }, query: { page: 1 } } }, res);
    expect(paginate.mock.calls[0][1]).toEqual({ book_id: 'b1', status: 'visible' });
    expect(currentReviewIds).toHaveBeenCalledWith({ bookIds: ['b1'], userIds: ['u1'] });
    expect(res.json.mock.calls[0][0].items.map((item) => item.is_current)).toEqual([true, false]);
  });

  it('listBookReviews responde 404 si el libro no existe', async () => {
    Book.exists.mockReturnValue(exists(null));
    await expect(
      listBookReviews({ validated: { params: { id: 'b9' }, query: {} } }, mockRes()),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('listMyReviews incluye el libro y el estado de cada reseña propia', async () => {
    paginate.mockResolvedValue(
      page([reviewDoc({ status: 'hidden', book_id: { _id: 'b1', title: 'Aura' } })]),
    );
    const res = mockRes();
    await listMyReviews({ user: reader, validated: { query: { page: 1 } } }, res);
    const [, filter, options] = paginate.mock.calls[0];
    expect(filter.user_id).toBe('u1');
    expect(filter.$or[0].status).toMatchObject({ $in: ['visible', 'hidden'] });
    expect(filter.$or[1].status).toBe('deleted');
    expect(options.populate).toEqual([{ path: 'book_id', select: 'title' }]);
    expect(res.json.mock.calls[0][0].items[0]).toMatchObject({
      book_id: 'b1',
      status: 'hidden',
      book: { id: 'b1', title: 'Aura' },
      is_current: false,
    });
  });
});
