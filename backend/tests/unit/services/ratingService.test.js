// ratingService con Review y Book mockeados (principio VI, research V2-R10; T077)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Review.js', () => ({ Review: { aggregate: vi.fn() } }));
vi.mock('../../../src/models/Book.js', () => ({ Book: { updateOne: vi.fn() } }));

const { Review } = await import('../../../src/models/Review.js');
const { Book } = await import('../../../src/models/Book.js');
const { currentReviewIds, ratingPipeline, recomputeBookRating, toRatingSummary } =
  await import('../../../src/services/ratingService.js');

const BOOK = '0123456789abcdef01234567';
const USER = 'abcdefabcdefabcdefabcdef';
const aggregateOf = (rows) => ({ session: vi.fn(async () => rows) });

beforeEach(() => vi.clearAllMocks());

describe('ratingPipeline', () => {
  it('cuenta solo las reseñas visibles del libro y toma la más reciente de cada lector', () => {
    const [match, sort, perUser, total] = ratingPipeline(BOOK);
    expect(String(match.$match.book_id)).toBe(BOOK);
    expect(match.$match.status).toBe('visible');
    expect(Object.entries(sort.$sort)).toEqual([
      ['user_id', 1],
      ['created_at', -1],
      ['_id', -1],
    ]);
    expect(perUser.$group).toMatchObject({ _id: '$user_id', rating: { $first: '$rating' } });
    expect(total.$group).toMatchObject({
      rating_avg: { $avg: '$rating' },
      rating_users: { $sum: 1 },
      reviews_count: { $sum: '$reviews' },
    });
  });
});

describe('toRatingSummary', () => {
  it('sin reseñas visibles deja el promedio en null y los recuentos a 0', () => {
    expect(toRatingSummary(undefined)).toEqual({
      rating_avg: null,
      rating_users: 0,
      reviews_count: 0,
    });
  });

  it('copia el promedio y los recuentos de la agregación', () => {
    expect(
      toRatingSummary({ _id: null, rating_avg: 4.5, rating_users: 2, reviews_count: 3 }),
    ).toEqual({ rating_avg: 4.5, rating_users: 2, reviews_count: 3 });
  });
});

describe('recomputeBookRating', () => {
  it('guarda los resúmenes en el libro dentro de la sesión', async () => {
    const aggregate = aggregateOf([
      { _id: null, rating_avg: 4, rating_users: 1, reviews_count: 2 },
    ]);
    Review.aggregate.mockReturnValue(aggregate);
    const summary = await recomputeBookRating(BOOK, 'session');
    expect(aggregate.session).toHaveBeenCalledWith('session');
    expect(Book.updateOne).toHaveBeenCalledWith(
      { _id: BOOK },
      { $set: { rating_avg: 4, rating_users: 1, reviews_count: 2 } },
      { session: 'session' },
    );
    expect(summary.rating_users).toBe(1);
  });

  it('sin reseñas visibles vacía la calificación', async () => {
    Review.aggregate.mockReturnValue(aggregateOf([]));
    await recomputeBookRating(BOOK);
    expect(Book.updateOne.mock.calls[0][1]).toEqual({
      $set: { rating_avg: null, rating_users: 0, reviews_count: 0 },
    });
  });
});

describe('currentReviewIds', () => {
  it('sin libros o lectores no consulta nada', async () => {
    expect(await currentReviewIds({ bookIds: [], userIds: [USER] })).toEqual(new Set());
    expect(await currentReviewIds({ bookIds: [BOOK], userIds: [] })).toEqual(new Set());
    expect(Review.aggregate).not.toHaveBeenCalled();
  });

  it('devuelve la última reseña visible de cada par libro-lector', async () => {
    Review.aggregate.mockReturnValue(aggregateOf([{ current: 'r2' }, { current: 'r5' }]));
    const ids = await currentReviewIds({ bookIds: [BOOK], userIds: [USER] });
    expect(ids).toEqual(new Set(['r2', 'r5']));
    const [match, sort, group] = Review.aggregate.mock.calls[0][0];
    expect(match.$match.status).toBe('visible');
    expect(String(match.$match.user_id.$in[0])).toBe(USER);
    expect(sort.$sort).toEqual({ created_at: -1, _id: -1 });
    expect(group.$group.current).toEqual({ $first: '$_id' });
  });
});
