// Tarjeta de libro y portada genérica (D4 del rediseño): un solo enlace y el favorito aparte
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { BookCard } from '../../src/components/BookCard.jsx';
import { BookCover } from '../../src/components/BookCover.jsx';

vi.mock('../../src/hooks/useAuth.js', () => ({
  useAuth: () => ({ user: null, status: 'ready' }),
}));

const book = {
  id: 'b1',
  title: 'Aura',
  authors: [{ name: 'Carlos Fuentes' }],
  genre: { name: 'Novela', slug: 'novela' },
  is_available: true,
  min_price_cents: 22900,
  cover_url: 'https://covers.openlibrary.org/b/id/1-M.jpg',
  is_favorite: false,
};

function renderCard(overrides = {}, props = {}) {
  render(
    <MemoryRouter>
      <BookCard book={{ ...book, ...overrides }} currency="MXN" {...props} />
    </MemoryRouter>,
  );
}

describe('BookCard', () => {
  it('«Explorar libro» es parte del único enlace y el favorito queda fuera de él', () => {
    renderCard();
    const link = screen.getByRole('link', { name: /Explorar libro/ });
    expect(link).toHaveAttribute('href', '/books/b1');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(within(link).queryByRole('button')).not.toBeInTheDocument();
    const favorite = screen.getByRole('button', { name: 'Favorito: Aura' });
    expect(link).not.toContainElement(favorite);
  });

  it('muestra categoría, autores, precio y la cifra del ranking', () => {
    renderCard({}, { stat: '4.5 de 5' });
    expect(screen.getByText('Novela')).toBeInTheDocument();
    expect(screen.getByText('Carlos Fuentes')).toBeInTheDocument();
    expect(screen.getByText(/^Desde /)).toBeInTheDocument();
    expect(screen.getByText('4.5 de 5')).toBeInTheDocument();
  });

  it('sin existencias lo avisa en lugar del precio y conserva el enlace', () => {
    renderCard({ is_available: false });
    expect(screen.getByText('Sin existencias')).toBeInTheDocument();
    expect(screen.queryByText(/^Desde /)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explorar libro/ })).toBeInTheDocument();
  });
});

describe('BookCover', () => {
  it('la portada genérica lleva el título y un solo nombre accesible', () => {
    render(<BookCover book={{ title: 'Aura', cover_url: '' }} />);
    const cover = screen.getByRole('img', { name: 'Portada genérica de Aura' });
    expect(cover).toHaveTextContent('Aura');
    // El símbolo es decorativo
    expect(cover.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('pasa a la genérica si la imagen no carga', () => {
    render(<BookCover book={{ title: 'Aura', cover_url: book.cover_url }} />);
    fireEvent.error(screen.getByRole('img', { name: 'Portada de Aura' }));
    expect(screen.getByRole('img', { name: 'Portada genérica de Aura' })).toBeInTheDocument();
  });
});
