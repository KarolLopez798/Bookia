// Paginación común de los listados: {items, page, limit, total, total_pages}
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

export function parsePagination({ page, limit } = {}) {
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const safeLimit =
    Number.isInteger(limit) && limit >= 1 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;
  return { page: safePage, limit: safeLimit };
}

export function emptyPage(pagination) {
  const { page, limit } = parsePagination(pagination);
  return { items: [], page, limit, total: 0, total_pages: 0 };
}

/**
 * Ejecuta la consulta paginada y el conteo en paralelo. Devuelve documentos planos (lean).
 */
export async function paginate(model, filter, { sort, projection, populate, page, limit } = {}) {
  const pagination = parsePagination({ page, limit });
  let query = model
    .find(filter, projection)
    .sort(sort)
    .skip((pagination.page - 1) * pagination.limit)
    .limit(pagination.limit);
  for (const option of populate ?? []) query = query.populate(option);
  // Sin filtro, el total sale de los metadatos de la colección: countDocuments({}) la recorre
  // entera (T098)
  const count =
    Object.keys(filter ?? {}).length === 0
      ? model.estimatedDocumentCount()
      : model.countDocuments(filter);
  const [items, total] = await Promise.all([query.lean(), count]);
  return {
    items,
    ...pagination,
    total,
    total_pages: Math.ceil(total / pagination.limit),
  };
}
