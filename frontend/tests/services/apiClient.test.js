import { describe, expect, it, vi } from 'vitest';
import { ApiError, UNAUTHORIZED_EVENT, apiRequest } from '../../src/services/apiClient.js';

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

function mockFetch(response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('apiRequest', () => {
  it('pide /api con la cookie de sesión y omite los parámetros vacíos', async () => {
    const fetchMock = mockFetch(jsonResponse(200, { items: [] }));

    const data = await apiRequest('/books', { query: { q: 'cien años', genre: '', page: 2 } });

    expect(data).toEqual({ items: [] });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/books?q=cien+a%C3%B1os&page=2');
    expect(options).toMatchObject({ method: 'GET', credentials: 'include', body: undefined });
  });

  it('envía el cuerpo como JSON', async () => {
    const fetchMock = mockFetch(jsonResponse(201, { id: '1' }));

    await apiRequest('/stores', { method: 'POST', body: { name: 'Tienda' } });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(options.body).toBe('{"name":"Tienda"}');
  });

  it('devuelve null en una respuesta 204', async () => {
    mockFetch({ ok: true, status: 204, json: () => Promise.reject(new Error('sin cuerpo')) });
    await expect(apiRequest('/auth/logout', { method: 'POST' })).resolves.toBeNull();
  });

  it('lanza ApiError con el código, el mensaje y los detalles del contrato', async () => {
    const details = [{ field: 'isbn', message: 'ISBN no válido' }];
    mockFetch(
      jsonResponse(400, {
        error: { code: 'VALIDATION_ERROR', message: 'Datos no válidos', details },
      }),
    );

    const error = await apiRequest('/books', { method: 'POST', body: {} }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', details });
    expect(error.message).toBe('Datos no válidos');
  });

  it('usa un error genérico si la respuesta no trae cuerpo', async () => {
    mockFetch({ ok: false, status: 502, json: () => Promise.reject(new Error('no JSON')) });

    const error = await apiRequest('/config').catch((e) => e);

    expect(error).toMatchObject({ status: 502, code: 'INTERNAL_ERROR', details: [] });
  });

  it('avisa de la sesión caducada ante un 401 en una ruta protegida', async () => {
    mockFetch(jsonResponse(401, { error: { code: 'UNAUTHENTICATED', message: 'Inicia sesión' } }));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);

    await apiRequest('/stores').catch(() => {});

    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('no emite el aviso en los 401 propios del login y de /auth/me', async () => {
    mockFetch(jsonResponse(401, { error: { code: 'INVALID_CREDENTIALS', message: 'x' } }));
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);

    await apiRequest('/auth/login', { method: 'POST', body: {} }).catch(() => {});
    await apiRequest('/auth/me').catch(() => {});

    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
    expect(listener).not.toHaveBeenCalled();
  });

  it('traduce un fallo de red a NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const error = await apiRequest('/config').catch((e) => e);

    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
