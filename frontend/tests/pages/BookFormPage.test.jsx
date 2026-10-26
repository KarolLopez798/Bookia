import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookFormPage } from '../../src/pages/admin/BookFormPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { NOVELA, bookDetail } from '../fixtures.js';

const books = vi.hoisted(() => ({ getBook: vi.fn(), createBook: vi.fn(), updateBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
const authors = vi.hoisted(() => ({ listAuthors: vi.fn(), createAuthor: vi.fn() }));
const publishers = vi.hoisted(() => ({ listPublishers: vi.fn(), createPublisher: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);
vi.mock('../../src/services/authorsService.js', () => authors);
vi.mock('../../src/services/publishersService.js', () => publishers);

function BooksList() {
  const location = useLocation();
  return <p>Lista de libros: {location.state?.toast}</p>;
}

function renderAt(entry) {
  const router = createMemoryRouter(
    [
      { path: '/admin/books', element: <BooksList /> },
      { path: '/admin/books/new', element: <BookFormPage /> },
      { path: '/admin/books/:id/edit', element: <BookFormPage /> },
    ],
    { initialEntries: [entry] },
  );
  render(<RouterProvider router={router} />);
}

async function fillNewBook(user) {
  await user.type(screen.getByLabelText('Título *'), 'Rayuela');
  await user.type(screen.getByLabelText('Autores *'), 'Cortázar');
  await user.click(await screen.findByRole('option', { name: 'Julio Cortázar' }));
  await user.selectOptions(screen.getByLabelText('Categoría *'), 'g1');
  await user.type(screen.getByLabelText('ISBN'), '978-84-376-0457-2');
  await user.type(screen.getByLabelText('Precio de referencia (MXN)'), '329.50');
}

describe('BookFormPage', () => {
  beforeEach(() => {
    books.getBook.mockReset();
    books.createBook.mockReset().mockResolvedValue(bookDetail());
    books.updateBook.mockReset().mockResolvedValue(bookDetail());
    config.listGenres.mockReset().mockResolvedValue([NOVELA]);
    config.getConfig.mockReset().mockResolvedValue({ cover_hosts: ['covers.openlibrary.org'] });
    authors.listAuthors.mockReset().mockResolvedValue({
      items: [{ id: 'a2', name: 'Julio Cortázar' }],
      page: 1,
      limit: 20,
      total: 1,
      total_pages: 1,
    });
    publishers.listPublishers.mockReset();
  });

  it('crea el libro con el precio en centavos y vuelve a la lista con el aviso', async () => {
    renderAt('/admin/books/new');
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Novela' });

    await fillNewBook(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(books.createBook).toHaveBeenCalledWith({
      title: 'Rayuela',
      author_ids: ['a2'],
      genre_id: 'g1',
      isbn: '978-84-376-0457-2',
      price_cents: 32950,
    });
    expect(await screen.findByText('Lista de libros: Libro guardado')).toBeInTheDocument();
  });

  it('indica los dominios de portadas permitidos (T108)', async () => {
    renderAt('/admin/books/new');
    expect(
      await screen.findByText('Opcional. Dominios permitidos: covers.openlibrary.org.'),
    ).toBeInTheDocument();
  });

  it('no envía nada si faltan campos obligatorios', async () => {
    renderAt('/admin/books/new');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Guardar libro' }));

    expect(books.createBook).not.toHaveBeenCalled();
    expect(screen.getByText('Indica al menos un autor')).toBeInTheDocument();
    expect(screen.getByLabelText('Título *')).toHaveAttribute('aria-invalid', 'true');
  });

  it('muestra el ISBN duplicado en su campo', async () => {
    books.createBook.mockRejectedValue(
      new ApiError({ status: 409, code: 'ISBN_TAKEN', message: 'Ya existe un libro con ese ISBN' }),
    );
    renderAt('/admin/books/new');
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Novela' });

    await fillNewBook(user);
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(await screen.findAllByText('Ya existe un libro con ese ISBN')).toHaveLength(2);
    expect(screen.getByLabelText('ISBN')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Guardar libro' })).toBeEnabled();
  });

  it('ante posibles duplicados muestra el aviso y permite guardarlo como libro distinto', async () => {
    books.createBook
      .mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: 'POSSIBLE_DUPLICATES',
          message: 'Hay libros parecidos en el catálogo',
          details: {
            candidates: [
              {
                match: 'exact',
                book: {
                  id: 'b7',
                  title: 'Rayuela',
                  authors: [{ id: 'a2', name: 'Julio Cortázar' }],
                },
              },
            ],
          },
        }),
      )
      .mockResolvedValue(bookDetail());
    renderAt('/admin/books/new');
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Novela' });

    await fillNewBook(user);
    await user.clear(screen.getByLabelText('ISBN'));
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    const notice = await screen.findByRole('region', {
      name: 'Puede que este libro ya esté en el catálogo',
    });
    expect(within(notice).getByText(/Mismo título y autor/)).toBeInTheDocument();
    // H5: el libro no se guardó, y el foco va al aviso para que se anuncie
    expect(
      within(notice).getByRole('heading', { name: 'Puede que este libro ya esté en el catálogo' }),
    ).toHaveFocus();
    expect(books.createBook.mock.calls[0][0]).not.toHaveProperty('isbn');

    await user.click(
      within(notice).getByRole('button', { name: 'Es un libro distinto: guardarlo' }),
    );
    expect(books.createBook).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Rayuela', confirm_distinct: true }),
    );
    expect(await screen.findByText('Lista de libros: Libro guardado')).toBeInTheDocument();
  });

  it('edita un libro: carga sus datos y al vaciar el año envía null', async () => {
    books.getBook.mockResolvedValue(bookDetail());
    renderAt('/admin/books/b1/edit');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Editar libro' })).toBeInTheDocument();
    expect(screen.getByLabelText('Precio de referencia (MXN)')).toHaveValue('399.00');
    await user.clear(screen.getByLabelText('Año de publicación'));
    await user.click(screen.getByRole('button', { name: 'Guardar libro' }));

    expect(books.updateBook).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ publication_year: null, publisher_id: 'p1', price_cents: 39900 }),
    );
  });

  it('muestra la página 404 si el libro a editar no existe', async () => {
    books.getBook.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Libro no encontrado' }),
    );
    renderAt('/admin/books/b404/edit');

    expect(
      await screen.findByRole('heading', { name: 'No encontramos esta página' }),
    ).toBeInTheDocument();
  });
});
