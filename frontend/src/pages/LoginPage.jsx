// Inicio de sesión: vuelve a ?next= o al inicio, y enlaza al registro de lectores (US1)
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { apiFieldErrors as fieldErrors } from '../utils/accountForms.js';
import { safeNext } from '../utils/safeNext.js';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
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
        className="flex w-full max-w-105 flex-col gap-4.5 rounded-md border border-line bg-white p-6 shadow-[0_2px_0_var(--color-line-strong)] sm:p-8"
      >
        <h1 className="font-display text-[34px] leading-tight font-medium">Iniciar sesión</h1>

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
        <Link to="/forgotPassword" className="self-start text-[15px] font-semibold">
          ¿Olvidaste tu contraseña?
        </Link>

        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="self-center text-muted">
          ¿No tienes cuenta?{' '}
          <Link to={`/register${location.search}`} className="font-semibold">
            Crear cuenta
          </Link>
        </p>
        <Link to="/" className="self-center font-semibold">
          Seguir como visitante
        </Link>
      </form>
    </div>
  );
}
