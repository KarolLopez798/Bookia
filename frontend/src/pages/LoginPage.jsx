// Inicio de sesión (historia 4, sin registro en el MVP): vuelve a ?next= o al catálogo
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { useAuth } from '../hooks/useAuth.js';

/** Solo se aceptan rutas internas para evitar redirecciones a otros sitios. */
function safeNext(next) {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
    ? next
    : '/';
}

const fieldErrors = (error) =>
  Object.fromEntries((error?.details ?? []).map(({ field, message }) => [field, message]));

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate(safeNext(searchParams.get('next')), { replace: true });
    } catch (loginError) {
      setError(loginError);
      setSubmitting(false);
    }
  }

  const errorsByField = fieldErrors(error);

  return (
    <div className="mx-auto flex max-w-290 justify-center px-4 pt-14 pb-18 sm:px-6">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex w-full max-w-105 flex-col gap-4.5 rounded-3xl border border-line bg-white p-6 shadow-[0_2px_0_var(--color-line-strong)] sm:p-8"
      >
        <h1 className="font-display text-[34px] leading-tight font-semibold">Iniciar sesión</h1>

        {error && <ErrorMessage>{error.message}</ErrorMessage>}

        <FormField
          label="Correo electrónico"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errorsByField.email}
        />
        <FormField
          label="Contraseña"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errorsByField.password}
        />

        <button
          type="submit"
          disabled={submitting}
          className="min-h-12.5 rounded-full bg-accent text-[17px] font-bold text-white hover:bg-accent-dark disabled:opacity-70"
        >
          {submitting ? 'Entrando…' : 'Entrar'}
        </button>
        <Link to="/" className="self-center font-semibold">
          Seguir como visitante
        </Link>
      </form>
    </div>
  );
}
