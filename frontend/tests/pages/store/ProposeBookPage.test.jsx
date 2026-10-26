// Proponer un libro desde la librería (T043, FR-016 y FR-017): duplicados e ISBN existente
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProposeBookPage } from '../../../src/pages/store/ProposeBookPage.jsx';
import { ApiError } from '../../../src/services/apiClient.js';
import { NOVELA, bookDetail } from '../../fixtures.js';

const books = vi.hoisted(() => ({ createBook: vi.fn(), updateBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
const authors = vi.hoisted(() => ({ listAuthors: vi.fn(), createAuthor: vi.fn() }));
const publishers = vi.hoisted(() => ({ listPublishers: vi.fn(), createPublisher: vi.fn() }));
vi.mock('../../../src/services/booksService.js', () => books);
vi.mock('../../../src/services/configService.js', () => config);
vi.mock('../../../src/services/authorsService.js', () => authors);
vi.mock('../../../src/services/publishersService.js', () => publishers);

function Inventory() {
  const location = useLocation();
  return (
    <p>
      Inventario {location.search} · {location.state?.toast}
    </p>
  );
}

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: '/store/inventory', element: <Inventory /> },
      { path: '/store/inventory/propose', element: <ProposeBookPage /> },
    ],
    { initialEntries: ['/store/inventory/propose'] },
  );
  render(<RouterProvider router={router} />);
}

async function fillBook(user) {
  await screen.findByRole('option', { name: 'Novela' });
  await user.type(screen.getByLabelText('Título *'), 'El llano en llamas');
  await user.type(screen.getByLabelText('Autores *'), 'Rulfo');
  await user.click(await screen.findByRole('option', { name: 'Juan Rulfo' }));
  await user.selectOptions(screen.getByLabelText('Categoría *'), 'g1');
}

describe('ProposeBookPage', () => {
  beforeEach(() => {
    books.createBook.mockReset().mockResolvedValue(bookDetail({ id: 'b7' }));
    config.listGenres.mockReset().mockResolvedValue([NOVELA]);
    config.getConfig.mockReset().mockResolvedValue({ cover_hosts: ['covers.openlibrary.org'] });
    authors.listAuthors.mockReset().mockResolvedValue({
      items: [{ id: 'a1', name: 'Juan Rulfo' }],
      page: 1,
      limit: 20,
      total: 1,
      total_pages: 1,
    });
  });

  it('crea el libro y vuelve al inventario con él preseleccionado', async () => {
    renderPage();
    const user = userEvent.setup();
    expect(
      await screen.findByRole('heading', { name: 'Proponer un libro nuevo' }),
    ).toBeInTheDocument();
    await fillBook(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));
    expect(books.createBook).toHaveBeenCalled();
    expect(await screen.findByText(/Inventario \?add=b7/)).toBeInTheDocument();
    expect(screen.getByText(/indica el stock y el precio/)).toBeInTheDocument();
  });

  it('ante posibles duplicados deja usar el libro existente sin crear otro', async () => {
    books.createBook.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'POSSIBLE_DUPLICATES',
        message: 'Hay libros parecidos en el catálogo',
        details: {
          candidates: [
            {
              match: 'exact',
              book: {
                id: 'b3',
                title: 'El llano en llamas',
                authors: [{ id: 'a1', name: 'Juan Rulfo' }],
              },
            },
          ],
        },
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await fillBook(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));
    await user.click(await screen.findByRole('button', { name: /^Usar este libro: / }));
    expect(await screen.findByText(/Inventario \?add=b3/)).toBeInTheDocument();
    expect(books.createBook).toHaveBeenCalledTimes(1);
  });

  it('con un ISBN que ya existe ofrece añadir ese libro', async () => {
    books.createBook.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'ISBN_TAKEN',
        message: 'Ya existe un libro con ese ISBN',
        details: { existing_book_id: 'b5' },
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await fillBook(user);
    await user.type(screen.getByLabelText('ISBN'), '9788437604183');
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));
    expect((await screen.findAllByText('Ya existe un libro con ese ISBN')).length).toBeGreaterThan(
      0,
    );
    await user.click(screen.getByRole('button', { name: 'Usar este libro' }));
    expect(await screen.findByText(/Inventario \?add=b5/)).toBeInTheDocument();
  });
});
