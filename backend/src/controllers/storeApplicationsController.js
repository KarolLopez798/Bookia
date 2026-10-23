// Solicitudes de cuenta de librería: el lector solicita y el administrador decide (FR-019, FR-020)
import { StoreApplication } from '../models/StoreApplication.js';
import { approveApplication, rejectApplication } from '../services/storeLifecycleService.js';
import { runInTransaction } from '../services/transaction.js';
import { HttpError } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';
import { toStoreApplication } from '../utils/serializers.js';

export async function createApplication(req, res) {
  // Comprobación previa para dar un mensaje claro; el índice único parcial cubre las carreras
  if (await StoreApplication.exists({ user_id: req.user._id, status: 'pending' })) {
    throw new HttpError(409, 'APPLICATION_PENDING', 'Ya tienes una solicitud pendiente');
  }
  const application = await StoreApplication.create({
    ...req.validated.body,
    user_id: req.user._id,
  });
  res.status(201).json(toStoreApplication(application));
}

export async function listMyApplications(req, res) {
  const applications = await StoreApplication.find({ user_id: req.user._id })
    .sort({ created_at: -1 })
    .lean();
  res.json(applications.map((application) => toStoreApplication(application)));
}

export async function listApplications(req, res) {
  const { status, page, limit } = req.validated.query;
  const result = await paginate(StoreApplication, status ? { status } : {}, {
    sort: { created_at: -1 },
    populate: [{ path: 'user_id', select: 'name email' }],
    page,
    limit,
  });
  res.json({
    ...result,
    items: result.items.map((application) => toStoreApplication(application, { withUser: true })),
  });
}

export async function approve(req, res) {
  const application = await runInTransaction((session) =>
    approveApplication(req.validated.params.id, req.user._id, session),
  );
  res.json(toStoreApplication(application));
}

export async function reject(req, res) {
  const application = await runInTransaction((session) =>
    rejectApplication(req.validated.params.id, req.validated.body.reason, req.user._id, session),
  );
  res.json(toStoreApplication(application));
}
