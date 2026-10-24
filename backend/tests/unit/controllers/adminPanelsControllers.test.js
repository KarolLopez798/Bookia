// adminReviewStatsController y auditLogsController con la paginación mockeada (T090)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));

const { paginate } = await import('../../../src/utils/pagination.js');
const { REVIEW_STATS_SORTS, reviewStats } =
  await import('../../../src/controllers/adminReviewStatsController.js');
const { listAuditLogs } = await import('../../../src/controllers/auditLogsController.js');

const pageOf = (items) => ({ items, page: 1, limit: 20, total: items.length, total_pages: 1 });
const run = async (handler, query) => {
  const res = { json: vi.fn() };
  await handler({ validated: { query: { page: 1, limit: 20, ...query } } }, res);
  return res.json.mock.calls[0][0];
};

beforeEach(() => vi.clearAllMocks());

describe('adminReviewStatsController', () => {
  it('solo pide libros con reseñas, con el orden elegido y la búsqueda normalizada', async () => {
    paginate.mockResolvedValue(
      pageOf([
        {
          _id: 'b1',
          title: 'Aura',
          author_ids: [],
          rating_avg: 3,
          rating_users: 2,
          reviews_count: 3,
        },
      ]),
    );
    const body = await run(reviewStats, { sort: 'rating', q: 'Páramo' });
    const [, filter, options] = paginate.mock.calls[0];
    expect(filter.reviews_count).toMatchObject({ $gt: 0 });
    expect(filter.$or).toHaveLength(2);
    expect(filter.$or[0].title_search.test('pedro paramo')).toBe(true);
    expect(options.sort).toBe(REVIEW_STATS_SORTS.rating);
    expect(body.items[0]).toMatchObject({
      book: { id: 'b1', title: 'Aura' },
      rating_avg: 3,
      rating_users: 2,
      reviews_count: 3,
    });
  });

  it('un libro sin calificación devuelve null y ceros', async () => {
    paginate.mockResolvedValue(pageOf([{ _id: 'b2', title: 'X', author_ids: [] }]));
    const body = await run(reviewStats, { sort: 'reviews' });
    expect(paginate.mock.calls[0][1]).not.toHaveProperty('$or');
    expect(body.items[0]).toMatchObject({ rating_avg: null, rating_users: 0, reviews_count: 0 });
  });
});

describe('auditLogsController', () => {
  it('ordena de la más reciente a la más antigua y filtra por tipo de objeto', async () => {
    paginate.mockResolvedValue(
      pageOf([
        {
          _id: 'e1',
          action: 'suspend',
          entity_type: 'store',
          entity_id: 's1',
          entity_label: 'La Esquina',
          user_id: { _id: 'a1', name: 'Admin' },
          created_at: new Date('2026-10-24'),
          before: { status: 'active' },
          after: { status: 'suspended' },
        },
        { _id: 'e2', action: 'status_change', entity_type: 'reservation', entity_id: 'r1' },
      ]),
    );
    const body = await run(listAuditLogs, { entity_type: 'store' });
    const [, filter, options] = paginate.mock.calls[0];
    expect(filter).toEqual({ entity_type: 'store' });
    expect(options.sort).toEqual({ created_at: -1, _id: -1 });
    expect(body.items[0]).toMatchObject({ id: 'e1', user: { id: 'a1', name: 'Admin' } });
    // Acción del sistema: sin actor ni instantáneas
    expect(body.items[1]).toMatchObject({
      user: null,
      before: null,
      after: null,
      entity_label: '',
    });
  });

  it('sin filtro consulta todas las entradas', async () => {
    paginate.mockResolvedValue(pageOf([]));
    await run(listAuditLogs, {});
    expect(paginate.mock.calls[0][1]).toEqual({});
  });
});
