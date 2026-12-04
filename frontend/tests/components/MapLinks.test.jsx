// Enlaces a Google Maps de una librería (V3 T052; FR-030 a FR-032)
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { CheckAddressLink, MapLinks } from '../../src/components/MapLinks.jsx';
import { ReservationCard } from '../../src/components/ReservationCard.jsx';
import { reservation } from '../reservationFixtures.js';

it('los dos enlaces dicen de qué librería son y se abren fuera sin compartir la página', () => {
  render(<MapLinks address="Juárez 5" storeName="La Esquina" />);
  for (const name of [
    'Ver en Google Maps: La Esquina (se abre en otra pestaña)',
    'Cómo llegar: La Esquina (se abre en otra pestaña)',
  ]) {
    const link = screen.getByRole('link', { name });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link.href).toMatch(/^https:\/\/www\.google\.com\/maps\//);
  }
});

it('sin dirección no hay enlaces, y la que se escribe se comprueba cuando hay algo que buscar', () => {
  const { rerender } = render(<MapLinks address={null} storeName="X" />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  rerender(<CheckAddressLink address=" Juá " />);
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  rerender(<CheckAddressLink address="Juárez 5" />);
  expect(screen.getByRole('link', { name: /^Comprobar en Google Maps/ })).toBeInTheDocument();
});

it('en las reservas los ve el lector, no la librería', () => {
  const card = (showReader) => (
    <MemoryRouter>
      <ul>
        <ReservationCard reservation={reservation()} currency="MXN" showReader={showReader} />
      </ul>
    </MemoryRouter>
  );
  const { rerender } = render(card(false));
  expect(screen.getByRole('link', { name: /^Cómo llegar/ })).toBeInTheDocument();
  rerender(card(true));
  expect(screen.queryByRole('link', { name: /^Cómo llegar/ })).not.toBeInTheDocument();
});
