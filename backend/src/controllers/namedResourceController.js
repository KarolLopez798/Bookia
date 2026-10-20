// CRUD común de autores y editoriales (FR-013a a FR-013c)
import { Book } from '../models/Book.js';
import { record } from '../services/auditService.js';
import { runInTransaction } from '../services/transaction.js';
import { containsRegExp } from '../utils/escapeRegExp.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { paginate } from '../utils/pagination.js';
import { toNamedEntity } from '../utils/serializers.js';

/**
 * @param {object} options
 * @param {import('mongoose').Model} options.Model Author o Publisher
 * @param {string} options.entityType tipo de entidad en audit_logs
 * @param {string} options.bookField campo de Book que guarda la referencia
 * @param {string} options.notFoundMessage mensaje del 404
 * @param {string} options.inUseCode código del 409 cuando algún libro lo referencia
 * @param {Function} [options.onRename] se ejecuta en la transacción tras cambiar el nombre
 */
export function createNamedResourceController(options) {
  const { Model, entityType, bookField, notFoundMessage, inUseCode, onRename } = options;

  const audit = (req, action, doc, before, session) =>
    record(
      {
        userId: req.user._id,
        action,
        entityType,
        entityId: doc._id,
        entityLabel: doc.name,
        before,
        after: action === 'delete' ? null : doc,
      },
      session,
    );

  async function findOr404(id, session) {
    const doc = await Model.findById(id).session(session ?? null);
    if (!doc) throw notFound(notFoundMessage);
    return doc;
  }

  return {
    async list(req, res) {
      const { q, page, limit } = req.validated.query;
      const term = normalizeSearch(q);
      const filter = term ? { name_search: containsRegExp(term) } : {};
      const result = await paginate(Model, filter, {
        sort: { name_search: 1 },
        projection: { name: 1 },
        page,
        limit,
      });
      res.json({ ...result, items: result.items.map(toNamedEntity) });
    },

    async get(req, res) {
      const doc = await findOr404(req.validated.params.id);
      const books = await Book.countDocuments({ [bookField]: doc._id });
      res.json({ ...toNamedEntity(doc), books });
    },

    async create(req, res) {
      const doc = await runInTransaction(async (session) => {
        const [created] = await Model.create([req.validated.body], { session });
        await audit(req, 'create', created, null, session);
        return created;
      });
      res.status(201).json(toNamedEntity(doc));
    },

    async update(req, res) {
      const doc = await runInTransaction(async (session) => {
        const current = await findOr404(req.validated.params.id, session);
        const before = current.toObject();
        current.set(req.validated.body);
        const renamed = current.isModified('name');
        await current.save({ session });
        if (renamed && onRename) await onRename(current._id, session);
        await audit(req, 'update', current, before, session);
        return current;
      });
      res.json(toNamedEntity(doc));
    },

    async remove(req, res) {
      await runInTransaction(async (session) => {
        const current = await findOr404(req.validated.params.id, session);
        const inUse = await Book.countDocuments({ [bookField]: current._id }).session(session);
        if (inUse > 0) {
          throw new HttpError(
            409,
            inUseCode,
            `No se puede eliminar: lo referencian ${inUse} libro(s)`,
          );
        }
        await current.deleteOne({ session });
        await audit(req, 'delete', current, current, session);
      });
      res.status(204).end();
    },
  };
}
