import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFavoriteToggle, useMyFavorites } from '../../src/hooks/useFavorites.js';
import { ApiError } from '../../src/services/apiClient.js';
import { bookSummary, page } from '../fixtures.js';

const favorites = vi.hoisted(() => ({
  listFavorites: vi.fn(),
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
}));
vi.mock('../../src/services/favoritesService.js', () => favorites);

/** Promesa que se resuelve o se rechaza cuando la prueba lo decide. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe('useFavoriteToggle', () => {
  beforeEach(() => {
    favorites.addFavorite.mockReset();
    favorites.removeFavorite.mockReset();
  });

  it('cambia al momento (optimista) y avisa cuando la API lo confirma', async () => {
    const request = deferred();
    favorites.addFavorite.mockReturnValue(request.promise);
    const onChange = vi.fn();
    const { result } = renderHook(() => useFavoriteToggle('b1', false, { onChange }));

    act(() => {
      result.current.toggle();
    });
    expect(result.current.isFavorite).toBe(true);
    expect(result.current.pending).toBe(true);
    expect(favorites.addFavorite).toHaveBeenCalledWith('b1');
    expect(onChange).not.toHaveBeenCalled();

    await act(async () => request.resolve(null));
    expect(result.current.pending).toBe(false);
    expect(result.current.isFavorite).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('vuelve al estado anterior y expone el error si la API falla', async () => {
    favorites.removeFavorite.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Sin conexión' }),
    );
    const onChange = vi.fn();
    const { result } = renderHook(() => useFavoriteToggle('b1', true, { onChange }));

    await act(async () => result.current.toggle());

    expect(favorites.removeFavorite).toHaveBeenCalledWith('b1');
    expect(result.current.isFavorite).toBe(true);
    expect(result.current.error.message).toBe('Sin conexión');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignora otra pulsación mientras la anterior está pendiente', async () => {
    const request = deferred();
    favorites.addFavorite.mockReturnValue(request.promise);
    const { result } = renderHook(() => useFavoriteToggle('b1'));

    act(() => {
      result.current.toggle();
    });
    await act(async () => result.current.toggle());
    expect(favorites.addFavorite).toHaveBeenCalledTimes(1);
    expect(favorites.removeFavorite).not.toHaveBeenCalled();
    await act(async () => request.resolve(null));
  });
});

describe('useMyFavorites', () => {
  // Con llaves: si beforeEach devuelve una función, Vitest la ejecuta como limpieza
  beforeEach(() => {
    favorites.listFavorites.mockReset();
  });

  it('carga la primera página y cambia de página', async () => {
    favorites.listFavorites.mockResolvedValue(
      page([bookSummary({ is_favorite: true })], { total_pages: 2 }),
    );
    const { result } = renderHook(() => useMyFavorites());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(favorites.listFavorites).toHaveBeenCalledWith({ page: 1 });
    expect(result.current.data.items).toHaveLength(1);

    act(() => result.current.setPage(2));
    await waitFor(() => expect(favorites.listFavorites).toHaveBeenLastCalledWith({ page: 2 }));
  });

  it('si la página se queda vacía al quitar el último favorito, vuelve a la anterior', async () => {
    favorites.listFavorites.mockResolvedValue(page([bookSummary()], { total_pages: 2 }));
    const { result } = renderHook(() => useMyFavorites());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.page).toBe(2));

    favorites.listFavorites.mockResolvedValueOnce(page([], { total: 1, total_pages: 1 }));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(favorites.listFavorites).toHaveBeenLastCalledWith({ page: 1 }));
  });

  it('expone el error de la API', async () => {
    favorites.listFavorites.mockRejectedValue(new Error('sin conexión'));
    const { result } = renderHook(() => useMyFavorites());
    await waitFor(() => expect(result.current.error?.message).toBe('sin conexión'));
    expect(result.current.loading).toBe(false);
  });
});
