// adminBooksController con los modelos y servicios mockeados (principio VI; T024 y T055 de V1)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Author.js', () => ({ Author: { find: vi.fn() } }));
vi.mock('../../../src/models/Book.js', () => ({
  Book: { create: vi.fn(), findById: vi.fn(), exists: vi.fn(), populate: vi.fn() },
}));
vi.mock('../../../src/models/StoreBook.js', () => ({ StoreBook: { countDocuments: vi.fn() } }));
vi.mock('../../../src/models/Favorite.js', () => ({ Favorite: { countDocuments: vi.fn() } }));
vi.mock('../../../src/models/Review.js', () => ({ Review: { countDocuments: vi.fn() } }));
vi.mock('../../../src/models/Reservation.js', () => ({
  Reservation: { countDocuments: vi.fn() },
}));
vi.mock('../../../src/services/duplicateService.js', () => ({ findDuplicates: vi.fn() }));
vi.mock('../../../src/services/bookRefsService.js', () => ({
  resolveBookRefs: vi.fn(async () => ({ authorSearch: 'autor' })),
}));
vi.mock('../../../src/services/auditService.js', () => ({ record: vi.fn() }));
vi.mock('../../../src/services/cascadeService.js', () => ({ deleteBookCascade: vi.fn() }));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/storeGuardService.js', () => ({ lockActiveOwnStore: vi.fn() }));
vi.mock('../../../src/controllers/booksController.js', () => ({
  loadBookDetail: vi.fn(async (id) => ({ id: String(id) })),
}));

const { Author } = await import('../../../src/models/Author.js');
const { Book } = await import('../../../src/models/Book.js');
const { StoreBook } = await import('../../../src/models/StoreBook.js');
const { Favorite } = await import('../../../src/models/Favorite.js');
const { Review } = await import('../../../src/models/Review.js');
const { Reservation } = await import('../../../src/models/Reservation.js');
const { findDuplicates } = await import('../../../src/services/duplicateService.js');
const { record } = await import('../../../src/services/auditService.js');
const { lockActiveOwnStore } = await import('../../../src/services/storeGuardService.js');
const { createBook, getBookDeletionImpact, updateBook } =
  await import('../../../src/controllers/adminBooksController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};
const createReq = (body) => ({ user: { _id: 'admin' }, validated: { body } });

beforeEach(() => {
  vi.clearAllMocks();
  Author.find.mockReturnValue({ lean: async () => [{ name: 'Autora' }] });
  Book.populate.mockImplementation(async (books) => books);
  Book.create.mockImplementation(async ([data]) => [{ _id: 'nuevo', ...data }]);
});

describe('createBook', () => {
  it('un ISBN existente responde 409 con el id del libro existente', async () => {
    findDuplicates.mockResolvedValue([{ match: 'isbn', book: { _id: 'existente' } }]);
    await expect(
      createBook(createReq({ title: 'T', isbn: '9788437604947', author_ids: ['a1'] }), mockRes()),
    ).rejects.toMatchObject({ code: 'ISBN_TAKEN', details: { existing_book_id: 'existente' } });
    expect(Book.create).not.toHaveBeenCalled();
  });

  it('sin ISBN pide confirmación si hay candidatos y no crea nada', async () => {
    findDuplicates.mockResolvedValue([
      { match: 'exact', book: { _id: 'b1', title: 'T', author_ids: [] } },
    ]);
    await expect(
      createBook(createReq({ title: 'T', author_ids: ['a1'] }), mockRes()),
    ).rejects.toMatchObject({ code: 'POSSIBLE_DUPLICATES' });
    expect(findDuplicates).toHaveBeenCalledWith({ title: 'T', authorNames: ['Autora'] });
    expect(Book.create).not.toHaveBeenCalled();
  });

  it('con confirm_distinct crea sin buscar duplicados, sin guardar la marca, y audita', async () => {
    const res = mockRes();
    await createBook(createReq({ title: 'T', author_ids: ['a1'], confirm_distinct: true }), res);
    expect(findDuplicates).not.toHaveBeenCalled();
    const [created] = Book.create.mock.calls[0][0];
    expect(created).not.toHaveProperty('confirm_distinct');
    expect(created).toMatchObject({ author_search: 'autor', created_by_store_id: null });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'create', entityType: 'book' }),
      'session',
    );
    expect(res.status).toHaveBeenCalledWith(201);
    // El administrador no tiene tienda: no hay nada que bloquear
    expect(lockActiveOwnStore).not.toHaveBeenCalled();
  });

  it('una librería bloquea su tienda activa dentro de la transacción (T107)', async () => {
    const req = {
      user: { _id: 'u1' },
      store: { _id: 's1' },
      validated: { body: { title: 'T', author_ids: ['a1'], confirm_distinct: true } },
    };
    await createBook(req, mockRes());
    expect(lockActiveOwnStore).toHaveBeenCalledWith('s1', 'u1', 'session');
    expect(Book.create.mock.calls[0][0][0]).toMatchObject({ created_by_store_id: 's1' });
  });

  it('si la tienda ya no está activa, no crea el libro', async () => {
    lockActiveOwnStore.mockRejectedValueOnce(
      Object.assign(new Error('Tu librería está suspendida'), {
        status: 403,
        code: 'STORE_SUSPENDED',
      }),
    );
    const req = {
      user: { _id: 'u1' },
      store: { _id: 's1' },
      validated: { body: { title: 'T', author_ids: ['a1'], confirm_distinct: true } },
    };
    await expect(createBook(req, mockRes())).rejects.toMatchObject({ code: 'STORE_SUSPENDED' });
    expect(Book.create).not.toHaveBeenCalled();
  });
});

describe('updateBook y getBookDeletionImpact', () => {
  it('responde 404 si el libro no existe', async () => {
    Book.findById.mockReturnValue({ session: async () => null });
    await expect(
      updateBook(
        { user: { _id: 'a' }, validated: { params: { id: 'x' }, body: { title: 'T' } } },
        mockRes(),
      ),
    ).rejects.toMatchObject({ status: 404 });
    Book.exists.mockResolvedValue(null);
    await expect(
      getBookDeletionImpact({ validated: { params: { id: 'x' } } }, mockRes()),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('el impacto cuenta las tiendas, las reservas activas, los favoritos y las reseñas', async () => {
    Book.exists.mockResolvedValue({ _id: 'b1' });
    StoreBook.countDocuments.mockResolvedValue(2);
    Reservation.countDocuments.mockResolvedValue(5);
    Favorite.countDocuments.mockResolvedValue(3);
    Review.countDocuments.mockResolvedValue(4);
    const res = mockRes();
    await getBookDeletionImpact({ validated: { params: { id: 'b1' } } }, res);
    expect(Reservation.countDocuments).toHaveBeenCalledWith({ book_id: 'b1', is_active: true });
    expect(res.json).toHaveBeenCalledWith({
      stores: 2,
      active_reservations: 5,
      favorites: 3,
      reviews: 4,
    });
    // Las reseñas borradas por su autor no cuentan (FR-044)
    expect(Review.countDocuments.mock.calls[0][0].status).toMatchObject({
      $in: ['visible', 'hidden'],
    });
  });
});
