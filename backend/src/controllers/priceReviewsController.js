// Cola de revisión de precios altos del administrador: /api/priceReviews (T111)
import { PriceReview } from '../models/PriceReview.js';
import { approvePriceReview, rejectPriceReview } from '../services/priceReviewService.js';
import { runInTransaction } from '../services/transaction.js';
import { paginate } from '../utils/pagination.js';
import { toPriceReview } from '../utils/serializers.js';

const POPULATE = [
  { path: 'store_id', select: 'name' },
  { path: 'book_id', select: 'title price_cents' },
];

async function loadReview(id) {
  return toPriceReview(await PriceReview.findById(id).populate(POPULATE).lean());
}

export async function listPriceReviews(req, res) {
  const { status, page, limit } = req.validated.query;
  const result = await paginate(PriceReview, status ? { status } : {}, {
    // Las más antiguas primero: es una cola
    sort: { created_at: status === 'pending' ? 1 : -1, _id: 1 },
    populate: POPULATE,
    page,
    limit,
  });
  res.json({ ...result, items: result.items.map(toPriceReview) });
}

export async function approve(req, res) {
  const review = await runInTransaction((session) =>
    approvePriceReview(req.validated.params.id, req.user._id, session),
  );
  res.json(await loadReview(review._id));
}

export async function reject(req, res) {
  const review = await runInTransaction((session) =>
    rejectPriceReview(req.validated.params.id, req.validated.body.reason, req.user._id, session),
  );
  res.json(await loadReview(review._id));
}
