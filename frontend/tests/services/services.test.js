import { beforeEach, describe, expect, it, vi } from 'vitest';

// La misma función simulada sobrevive a vi.resetModules (necesario para la caché de getConfig)
const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/apiClient.js', () => ({ apiRequest }));

const authService = await import('../../src/services/authService.js');
const booksService = await import('../../src/services/booksService.js');
const authorsService = await import('../../src/services/authorsService.js');
const publishersService = await import('../../src/services/publishersService.js');
const storesService = await import('../../src/services/storesService.js');
const myStoreService = await import('../../src/services/myStoreService.js');
const applicationsService = await import('../../src/services/storeApplicationsService.js');

describe('servicios de librerías (M3)', () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it('storesService usa las rutas de administración de V2', async () => {
    await storesService.listStores({ page: 2, owner: 'none' });
    await storesService.getStore('s1');
    await storesService.assignStoreOwner('s1', 'u1');
    await storesService.getStoreDeletionImpact('s1');
    await storesService.deleteStore('s1');
    expect(apiRequest.mock.calls).toEqual([
      ['/stores', { query: { page: 2, status: undefined, owner: 'none' } }],
      ['/stores/s1'],
      ['/stores/s1/assignOwner', { method: 'POST', body: { user_id: 'u1' } }],
      ['/stores/s1/deletionImpact'],
      ['/stores/s1', { method: 'DELETE' }],
    ]);
  });

  it('myStoreService trabaja siempre sobre /myStore, sin ids de tienda', async () => {
    await myStoreService.getMyStore();
    await myStoreService.updateMyStore({ pickup_window_days: 5 });
    await myStoreService.listMyBooks({ q: 'rulfo', page: 1 });
    await myStoreService.addMyBook({ book_id: 'b1', stock: 2, store_price_cents: 100 });
    await myStoreService.updateMyBook('b1', { stock: 3 });
    await myStoreService.removeMyBook('b1');
    expect(apiRequest.mock.calls).toEqual([
      ['/myStore'],
      ['/myStore', { method: 'PATCH', body: { pickup_window_days: 5 } }],
      ['/myStore/books', { query: { q: 'rulfo', page: 1 } }],
      [
        '/myStore/books',
        { method: 'POST', body: { book_id: 'b1', stock: 2, store_price_cents: 100 } },
      ],
      ['/myStore/books/b1', { method: 'PATCH', body: { stock: 3 } }],
      ['/myStore/books/b1', { method: 'DELETE' }],
    ]);
  });

  it('storeApplicationsService usa las rutas de solicitudes', async () => {
    await applicationsService.createApplication({ store_name: 'X' });
    await applicationsService.listMyApplications();
    await applicationsService.listApplications({ status: 'pending', page: 1 });
    await applicationsService.approveApplication('a1');
    await applicationsService.rejectApplication('a1', 'Falta el teléfono');
    expect(apiRequest.mock.calls).toEqual([
      ['/storeApplications', { method: 'POST', body: { store_name: 'X' } }],
      ['/storeApplications/mine'],
      ['/storeApplications', { query: { status: 'pending', page: 1 } }],
      ['/storeApplications/a1/approve', { method: 'POST' }],
      ['/storeApplications/a1/reject', { method: 'POST', body: { reason: 'Falta el teléfono' } }],
    ]);
  });
});

describe('servicios de libros, autores y editoriales', () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it('booksService usa las rutas y métodos del contrato', async () => {
    await booksService.listBooks({ q: 'paz', genre: 'ensayo', page: 2 });
    await booksService.getBook('b 1');
    await booksService.createBook({ title: 'X' });
    await booksService.updateBook('b1', { price_cents: 100 });
    await booksService.getBookDeletionImpact('b1');
    await booksService.deleteBook('b1');

    expect(apiRequest.mock.calls).toEqual([
      ['/books', { query: { q: 'paz', genre: 'ensayo', page: 2 } }],
      ['/books/b%201'],
      ['/books', { method: 'POST', body: { title: 'X' } }],
      ['/books/b1', { method: 'PATCH', body: { price_cents: 100 } }],
      ['/books/b1/deletionImpact'],
      ['/books/b1', { method: 'DELETE' }],
    ]);
  });

  it('authorsService y publishersService buscan y crean por nombre', async () => {
    await authorsService.listAuthors({ q: 'rulfo' });
    await authorsService.createAuthor('Juan Rulfo');
    await publishersService.listPublishers({ q: 'era' });
    await publishersService.createPublisher('Era');

    expect(apiRequest.mock.calls).toEqual([
      ['/authors', { query: { q: 'rulfo', page: undefined } }],
      ['/authors', { method: 'POST', body: { name: 'Juan Rulfo' } }],
      ['/publishers', { query: { q: 'era', page: undefined } }],
      ['/publishers', { method: 'POST', body: { name: 'Era' } }],
    ]);
  });
});

describe('authService', () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it('login envía el correo y la contraseña', async () => {
    apiRequest.mockResolvedValue({ id: '1', role: 'admin' });

    await authService.login('admin@ejemplo.com', 'Clave1234');

    expect(apiRequest).toHaveBeenCalledWith('/auth/login', {
      method: 'POST',
      body: { email: 'admin@ejemplo.com', password: 'Clave1234' },
    });
  });

  it('logout y me usan sus rutas', async () => {
    await authService.logout();
    await authService.me();

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/auth/logout', { method: 'POST' });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/auth/me');
  });
});

describe('configService', () => {
  beforeEach(() => {
    apiRequest.mockReset();
    vi.resetModules();
  });

  it('pide la configuración una sola vez', async () => {
    const { getConfig } = await import('../../src/services/configService.js');
    apiRequest.mockResolvedValue({ currency: 'MXN' });

    await getConfig();
    const config = await getConfig();

    expect(config).toEqual({ currency: 'MXN' });
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('vuelve a intentarlo si la primera petición falla', async () => {
    const { getConfig } = await import('../../src/services/configService.js');
    apiRequest.mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ currency: 'MXN' });

    await expect(getConfig()).rejects.toThrow('sin red');
    await expect(getConfig()).resolves.toEqual({ currency: 'MXN' });
  });

  it('listGenres pide /genres', async () => {
    const { listGenres } = await import('../../src/services/configService.js');
    apiRequest.mockResolvedValue([]);

    await listGenres();

    expect(apiRequest).toHaveBeenCalledWith('/genres');
  });
});
