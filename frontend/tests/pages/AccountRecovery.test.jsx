// Recuperar la contraseña y confirmar el correo (V3 T027; FR-010 a FR-013)
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EmailVerificationBanner,
  EmailVerificationNotice,
} from '../../src/components/EmailVerificationNotice.jsx';
import { ForgotPasswordPage } from '../../src/pages/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from '../../src/pages/ResetPasswordPage.jsx';
import { VerifyEmailPage } from '../../src/pages/VerifyEmailPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const account = vi.hoisted(() => ({
  requestPasswordReset: vi.fn(),
  checkPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
}));
const auth = vi.hoisted(() => ({ me: vi.fn() }));
const session = vi.hoisted(() => ({ user: null, setUser: vi.fn() }));
vi.mock('../../src/services/accountService.js', () => account);
vi.mock('../../src/services/authService.js', () => auth);
vi.mock('../../src/hooks/useAuth.js', () => ({ useAuth: () => session }));

const READER = { id: 'u1', email: 'ana@prueba.dev', role: 'user', email_verified: false };
const INVALID = new ApiError({ status: 410, code: 'TOKEN_INVALID', message: 'El enlace caducó' });

function renderAt(path) {
  const router = createMemoryRouter(
    [
      { path: '/forgotPassword', element: <ForgotPasswordPage /> },
      { path: '/resetPassword/:token', element: <ResetPasswordPage /> },
      { path: '/verifyEmail/:token', element: <VerifyEmailPage /> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}

beforeEach(() => {
  vi.clearAllMocks();
  session.user = null;
  account.requestPasswordReset.mockResolvedValue({ message: 'Si hay una cuenta, te llegará' });
  account.checkPasswordReset.mockResolvedValue({ valid: true });
  account.resetPassword.mockResolvedValue(null);
  account.verifyEmail.mockResolvedValue({ email_verified: true });
  account.resendVerification.mockResolvedValue({ message: 'Te enviamos un correo' });
  auth.me.mockRejectedValue(new Error('sin sesión'));
});

describe('ForgotPasswordPage', () => {
  it('envía el correo y muestra el mensaje de la API', async () => {
    const user = renderAt('/forgotPassword');
    await user.type(screen.getByLabelText('Correo electrónico'), ' ana@prueba.dev ');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(account.requestPasswordReset).toHaveBeenCalledWith('ana@prueba.dev');
    expect(await screen.findByRole('status')).toHaveTextContent('Si hay una cuenta, te llegará');
    expect(screen.queryByRole('button', { name: 'Enviar enlace' })).not.toBeInTheDocument();
  });

  it('muestra el error del campo', async () => {
    account.requestPasswordReset.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Datos no válidos',
        details: [{ field: 'email', message: 'Correo no válido' }],
      }),
    );
    const user = renderAt('/forgotPassword');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByText('Correo no válido')).toBeInTheDocument();
  });
});

describe('ResetPasswordPage', () => {
  const fill = async (user, password, confirm = password) => {
    await user.type(await screen.findByLabelText('Contraseña nueva'), password);
    await user.type(screen.getByLabelText('Repite la contraseña nueva'), confirm);
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  };

  it('cambia la contraseña y cierra la sesión de este navegador', async () => {
    session.user = READER;
    const user = renderAt('/resetPassword/abc');
    await fill(user, 'Nueva12345');
    expect(account.resetPassword).toHaveBeenCalledWith('abc', 'Nueva12345');
    expect(await screen.findByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(session.setUser).toHaveBeenCalledWith(null);
  });

  it('valida antes de enviar', async () => {
    const user = renderAt('/resetPassword/abc');
    await fill(user, 'corta', 'otra');
    expect(screen.getByText('Las contraseñas no coinciden')).toBeInTheDocument();
    expect(account.resetPassword).not.toHaveBeenCalled();
  });

  it('un enlace que no vale ofrece pedir otro, al abrirlo o al guardar', async () => {
    account.resetPassword.mockRejectedValue(INVALID);
    const user = renderAt('/resetPassword/abc');
    await fill(user, 'Nueva12345');
    expect(await screen.findByRole('alert')).toHaveTextContent('El enlace caducó');
    expect(screen.getByRole('link', { name: 'Pedir otro enlace' })).toHaveAttribute(
      'href',
      '/forgotPassword',
    );
  });
});

describe('VerifyEmailPage', () => {
  it('confirma el correo y actualiza la sesión con lo que dice la API', async () => {
    session.user = READER;
    const verified = { ...READER, email_verified: true };
    auth.me.mockResolvedValue(verified);
    renderAt('/verifyEmail/abc');
    expect(await screen.findByText(/tu correo está confirmado/)).toBeInTheDocument();
    expect(account.verifyEmail).toHaveBeenCalledWith('abc');
    await vi.waitFor(() => expect(session.setUser).toHaveBeenCalledWith(verified));
  });

  it('con un enlace caducado explica qué hacer', async () => {
    account.verifyEmail.mockRejectedValue(INVALID);
    renderAt('/verifyEmail/abc');
    expect(await screen.findByRole('alert')).toHaveTextContent('El enlace caducó');
    expect(screen.getByText(/Inicia sesión y pide que te reenviemos/)).toBeInTheDocument();
  });
});

describe('aviso de correo sin confirmar', () => {
  it('la banda solo aparece con sesión y el correo sin confirmar, y reenvía', async () => {
    const { rerender } = render(<EmailVerificationBanner />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    session.user = READER;
    rerender(<EmailVerificationBanner key="2" />);
    expect(screen.getByRole('complementary')).toHaveTextContent('ana@prueba.dev');
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar correo' }));
    expect(await screen.findByText(/Te enviamos un correo\. Mira también/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('si se alcanza el límite lo dice y deja volver a intentarlo', async () => {
    account.resendVerification.mockRejectedValue(
      new ApiError({ status: 429, code: 'TOO_MANY_REQUESTS', message: 'Prueba en una hora' }),
    );
    render(<EmailVerificationNotice action="reservar" />);
    expect(screen.getByText('Confirma tu correo para reservar.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar correo' }));
    expect(await screen.findByText('Prueba en una hora')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reenviar correo' })).toBeEnabled();
  });
});
