// Regla de propiedad de cada colección: equivale a la seguridad a nivel de fila que MongoDB no
// tiene (V3, FR-035 y FR-036; research V3-R11 y data-model.md § Reglas de propiedad). Añade el dueño
// a cada operación de Mongoose hecha al atender una petición, aunque el código olvide filtrar.
// No cubre Model.collection (controlador nativo), que ESLint prohíbe, ni las etapas $lookup
import mongoose from 'mongoose';
import { currentIdentity } from './requestContext.js';

const QUERY = { query: true, document: false };
const DOCUMENT = { query: false, document: true };
const READS = ['find', 'findOne', 'countDocuments', 'distinct'];
const WRITES = [
  'findOneAndUpdate',
  'findOneAndReplace',
  'findOneAndDelete',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
];

const nothing = () => ({ _id: mongoose.trusted({ $in: [] }) });
const sameId = (a, b) => a != null && String(a) === String(b);

class OwnerPolicyError extends Error {
  constructor(model) {
    super(`Regla de propiedad: ${model} no pertenece a quien hace la petición`);
    this.name = 'OwnerPolicyError';
  }
}

/**
 * `owners`: campo del documento → dato de la identidad que debe coincidir ('userId' o 'storeId');
 *   con varios, basta uno. Sin ninguno, solo el administrador.
 * `publicRead`: cualquiera lee; solo el dueño escribe.
 * `internal`: solo el sistema, ni siquiera el administrador.
 * `anyoneInserts`: cualquier petición puede añadir (el registro de acciones).
 */
export function ownerPolicy(schema, options) {
  const { owners = {}, publicRead = false, internal = false, anyoneInserts = false } = options;
  schema.statics.ownerPolicy = options;

  /** null: sin límite. Si no, los pares {campo: id} que dan derecho (ninguno: se deniega). */
  function rightsOf(identity, access) {
    if (identity.role === 'system') return null;
    if (!internal && identity.role === 'admin') return null;
    if (access === 'read' && publicRead) return null;
    if (internal) return [];
    return Object.entries(owners)
      .filter(([, key]) => identity[key])
      .map(([field, key]) => [field, identity[key]]);
  }

  const conditionOf = (rights) => {
    const conditions = rights.map(([field, id]) => ({ [field]: id }));
    if (conditions.length === 0) return nothing();
    return conditions.length === 1 ? conditions[0] : { $or: conditions };
  };

  function limitQuery(query, access) {
    const rights = rightsOf(currentIdentity(), access);
    if (!rights) return;
    const filter = query.getFilter();
    // Si el código ya filtra por el mismo dueño no se repite: un upsert con el campo dos veces falla
    if (!rights.some(([field, id]) => sameId(filter[field], id))) query.and([conditionOf(rights)]);
  }

  /** Cambiar el dueño de un documento propio sería regalárselo a otro. */
  function assertKeepsOwner(query) {
    const rights = rightsOf(currentIdentity(), 'write');
    const update = query.getUpdate?.();
    if (!rights || !update) return;
    const values = { ...update, ...update.$set, ...update.$setOnInsert };
    for (const field of Object.keys(owners)) {
      if (!(field in values)) continue;
      const own = rights.some(([name, id]) => name === field && sameId(values[field], id));
      if (!own) throw new OwnerPolicyError(query.model.modelName);
    }
  }

  function assertOwnDocument(doc, modelName) {
    const isNew = doc.isNew ?? true;
    if (isNew && anyoneInserts) return;
    const rights = rightsOf(currentIdentity(), 'write');
    if (!rights) return;
    const changedOwner = !isNew && Object.keys(owners).some((field) => doc.isModified?.(field));
    const own = rights.some(([field, id]) => sameId(doc[field], id));
    if (!own || changedOwner) throw new OwnerPolicyError(modelName);
  }

  schema.pre(READS, QUERY, function limitRead() {
    limitQuery(this, 'read');
  });
  schema.pre(WRITES, QUERY, function limitWrite() {
    assertKeepsOwner(this);
    limitQuery(this, 'write');
  });
  schema.pre('estimatedDocumentCount', function limitCount() {
    // No admite filtro: solo vale para quien puede leerlo todo
    if (rightsOf(currentIdentity(), 'read')) throw new OwnerPolicyError(this.model.modelName);
  });
  schema.pre('aggregate', function limitAggregate() {
    const rights = rightsOf(currentIdentity(), 'read');
    if (rights) this.pipeline().unshift({ $match: conditionOf(rights) });
  });
  schema.pre('save', function limitSave() {
    assertOwnDocument(this, this.constructor.modelName);
  });
  schema.pre(['updateOne', 'deleteOne'], DOCUMENT, function limitDocument() {
    assertOwnDocument(this, this.constructor.modelName);
  });
  schema.pre('insertMany', function limitInsertMany(next, docs) {
    for (const doc of [docs].flat()) assertOwnDocument(doc, this.modelName);
    next();
  });
  schema.pre('bulkWrite', function limitBulkWrite(next) {
    if (rightsOf(currentIdentity(), 'write')) throw new OwnerPolicyError(this.modelName);
    next();
  });
}
