// Registro público de lectores (FR-001, US1 escenarios 1 y 2): crea la cuenta y abre la sesión
import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { useAuth } from '../hooks/useAuth.js';
import {
  PASSWORD_POLICY_MESSAGE,
  apiFieldErrors,
  validateRegister,
} from '../utils/accountForms.js';
import { safeNext } from '../utils/safeNext.js';

const EMPTY = { name: '', email: '', password: '', confirm: '' };

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [fields, setFields] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const bind = (name) => ({
    name,
    value: fields[name],
    error: errors[name],
    onChange: (event) => setFields((current) => ({ ...current, [name]: event.target.value })),
  });

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    const clientErrors = validateRegister(fields);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      await register({
        name: fields.name.trim(),
        email: fields.email.trim(),
        password: fields.password,
      });
      navigate(safeNext(searchParams.get('next')), { replace: true });
    } catch (registerError) {
      const byField = apiFieldErrors(registerError);
      if (registerError.code === 'EMAIL_TAKEN') byField.email = registerError.message;
      setErrors(byField);
      if (Object.keys(byField).length === 0) setError(registerError);
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-290 justify-center px-4 pt-14 pb-18 sm:px-6">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex w-full max-w-105 flex-col gap-4.5 rounded-3xl border border-line bg-white p-6 shadow-[0_2px_0_var(--color-line-strong)] sm:p-8"
      >
        <h1 className="font-display text-[34px] leading-tight font-semibold">Crear cuenta</h1>
        <p className="text-muted">Guarda favoritos, reserva libros y comparte reseñas.</p>

        {error && <ErrorMessage>{error.message}</ErrorMessage>}

        <FormField label="Nombre visible" autoComplete="name" required {...bind('name')} />
        <FormField
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          required
          {...bind('email')}
        />
        <FormField
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          required
          hint={errors.password ? undefined : PASSWORD_POLICY_MESSAGE}
          {...bind('password')}
        />
        <FormField
          label="Repite la contraseña"
          type="password"
          autoComplete="new-password"
          required
          {...bind('confirm')}
        />

        <button
          type="submit"
          disabled={submitting}
          className="min-h-12.5 rounded-full bg-accent text-[17px] font-bold text-white hover:bg-accent-dark disabled:opacity-70"
        >
          {submitting ? 'Creando la cuenta…' : 'Crear cuenta'}
        </button>
        <p className="self-center text-muted">
          ¿Ya tienes cuenta?{' '}
          <Link to={`/login${location.search}`} className="font-semibold">
            Inicia sesión
          </Link>
        </p>
      </form>
    </div>
  );
}
