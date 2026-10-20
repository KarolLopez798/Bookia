import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useBooks } from '../../src/hooks/useBooks.js';
import { page } from '../fixtures.js';

const books = vi.hoisted(() => ({ listBooks: vi.fn(), getBook: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);

function renderAt(url) {
  const wrapper = ({ children }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;
  return renderHook(() => ({ books: useBooks(), location: useLocation() }), { wrapper });
}

describe('useBooks', () => {
  // Con llaves: si beforeEach devuelve una función, Vitest la ejecuta como limpieza
  beforeEach(() => {
    books.listBooks.mockReset().mockResolvedValue(page([]));
  });

  it('lee q, genre y page de la URL', async () => {
    const { result } = renderAt('/?q=soledad&genre=novela&page=2');

    await waitFor(() => expect(result.current.books.loading).toBe(false));
    expect(books.listBooks).toHaveBeenCalledWith({ q: 'soledad', genre: 'novela', page: 2 });
    expect(result.current.books.hasFilters).toBe(true);
  });

  it('sin parámetros pide la primera página sin filtros', async () => {
    const { result } = renderAt('/?page=abc');

    await waitFor(() => expect(result.current.books.loading).toBe(false));
    expect(books.listBooks).toHaveBeenCalledWith({ q: undefined, genre: undefined, page: 1 });
    expect(result.current.books.hasFilters).toBe(false);
  });

  it('cambiar un filtro vuelve a la página 1 y conserva los demás', async () => {
    const { result } = renderAt('/?q=paz&page=3');
    await waitFor(() => expect(result.current.books.loading).toBe(false));

    act(() => result.current.books.setParams({ genre: 'ensayo' }));

    await waitFor(() => expect(result.current.location.search).toBe('?q=paz&genre=ensayo'));
  });

  it('cambiar de página la escribe en la URL, salvo la página 1', async () => {
    const { result } = renderAt('/?q=paz');
    await waitFor(() => expect(result.current.books.loading).toBe(false));

    act(() => result.current.books.setParams({ page: 2 }));
    await waitFor(() => expect(result.current.location.search).toBe('?q=paz&page=2'));

    act(() => result.current.books.setParams({ page: 1 }));
    await waitFor(() => expect(result.current.location.search).toBe('?q=paz'));
  });

  it('clearFilters vacía la URL y reload repite la petición', async () => {
    const { result } = renderAt('/?q=paz&genre=ensayo');
    await waitFor(() => expect(result.current.books.loading).toBe(false));

    act(() => result.current.books.clearFilters());
    await waitFor(() => expect(result.current.location.search).toBe(''));

    const calls = books.listBooks.mock.calls.length;
    act(() => result.current.books.reload());
    await waitFor(() => expect(books.listBooks.mock.calls.length).toBe(calls + 1));
  });

  it('expone el error de la API', async () => {
    books.listBooks.mockRejectedValue(new Error('sin conexión'));
    const { result } = renderAt('/');

    await waitFor(() => expect(result.current.books.error?.message).toBe('sin conexión'));
    expect(result.current.books.loading).toBe(false);
  });
});
