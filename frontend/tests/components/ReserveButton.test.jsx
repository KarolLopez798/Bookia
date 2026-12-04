// Botón «Reservar» de cada oferta (T061 y T071; US4 escenarios 1 y 12, FR-026)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReserveButton } from '../../src/components/ReserveButton.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { useAuth } from '../../src/hooks/useAuth.js';
import { ApiError } from '../../src/services/apiClient.js';
import { offer } from '../fixtures.js';
import { reservation } from '../reservationFixtures.js';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
const reservations = vi.hoisted(() => ({ createReservation: vi.fn() }));
vi.mock('../../src/services/reservationsService.js', () => reservations);

const BOOK = { id: 'b1', title: 'Cien años de soledad' };
const userWith = (role) => ({ id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role, store: null });

// Indica cuándo se ha resuelto la sesión, para comprobar después lo que no se muestra
function SessionProbe() {
  const { status } = useAuth();
  return <p>Sesión: {status}</p>;
}

function renderButton({ user = userWith('user'), targets = [offer()] } = {}) {
  if (user) auth.me.mockResolvedValue(user);
  else auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  const router = createMemoryRouter(
    [
      {
        path: '/books/:id',
        element: (
          <>
            <SessionProbe />
            {targets.map((target) => (
              <ReserveButton key={target.store_id} book={BOOK} offer={target} currency="MXN" />
            ))}
          </>
        ),
      },
      { path: '/login', element: <p>Página de inicio de sesión</p> },
      { path: '/me/reservations', element: <p>Mis reservas</p> },
    ],
    { initialEntries: ['/books/b1'] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

it('con el correo sin confirmar explica por qué no se puede reservar (V3)', async () => {
  renderButton({ user: { ...userWith('user'), email_verified: false } });
  expect(await screen.findByText('Confirma tu correo para reservar.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Reservar/ })).not.toBeInTheDocument();
});

describe('ReserveButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reservations.createReservation.mockResolvedValue(reservation());
  });

  it('invita al visitante a iniciar sesión y vuelve después a la ficha', async () => {
    const router = renderButton({ user: null });
    const user = userEvent.setup();
    const link = await screen.findByRole('link', { name: 'Inicia sesión para reservar' });
    expect(link).toHaveAttribute('href', '/login?next=%2Fbooks%2Fb1');
    await user.click(link);
    expect(await screen.findByText('Página de inicio de sesión')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Fbooks%2Fb1');
  });

  it('se oculta en las ofertas sin existencias', async () => {
    renderButton({
      targets: [
        offer(),
        offer({ store_id: 's2', store_name: 'Agotada', available: 0, can_reserve: false }),
      ],
    });
    expect(
      await screen.findByRole('button', { name: 'Reservar en Librería Demo Centro' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Reservar/ })).toHaveLength(1);
  });

  it.each(['store', 'admin'])('una cuenta %s no ve la opción de reservar', async (role) => {
    renderButton({ user: userWith(role) });
    expect(await screen.findByText('Sesión: authenticated')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reservar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /reservar/ })).not.toBeInTheDocument();
  });

  it('el lector confirma con el precio y envía la solicitud', async () => {
    renderButton();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Reservar en Librería Demo Centro' }),
    );
    const dialog = screen.getByRole('dialog', { name: '¿Reservar «Cien años de soledad»?' });
    expect(within(dialog).getByText('$399.00')).toBeInTheDocument();
    expect(within(dialog).getByText(/no se aparta ningún ejemplar/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Enviar solicitud' }));
    expect(reservations.createReservation).toHaveBeenCalledWith({ book_id: 'b1', store_id: 's1' });
    expect(await screen.findByText(/Solicitud enviada/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver mis reservas' })).toHaveAttribute(
      'href',
      '/me/reservations',
    );
  });

  it('muestra el error de la API sin cerrar el diálogo', async () => {
    reservations.createReservation.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'RESERVATION_LIMIT',
        message: 'No puedes tener más de 5 reservas activas',
      }),
    );
    renderButton();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Reservar en Librería Demo Centro' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar solicitud' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'No puedes tener más de 5 reservas activas',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reservar en Librería Demo Centro' })).toBeVisible();
  });
});
