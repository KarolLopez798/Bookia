// Elegir una contraseña nueva con el enlace del correo (/resetPassword/:token; V3, FR-011)
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AccountCard } from '../components/AccountCard.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { checkPasswordReset, resetPassword } from '../services/accountService.js';
import {
  PASSWORD_POLICY_MESSAGE,
  apiFieldErrors,
  meetsPasswordPolicy,
} from '../utils/accountForms.js';

function PasswordForm({ token, onDone, onInvalid }) {
  const [fields, setFields] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const bind = (name) => ({
    name,
    type: 'password',
    autoComplete: 'new-password',
    value: fields[name],
    error: errors[name],
    onChange: (event) => setFields((current) => ({ ...current, [name]: event.target.value })),
  });

  async function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!meetsPasswordPolicy(fields.password)) found.password = PASSWORD_POLICY_MESSAGE;
    if (fields.confirm !== fields.password) found.confirm = 'Las contraseñas no coinciden';
    setErrors(found);
    setError(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await resetPassword(token, fields.password);
      onDone();
    } catch (saveError) {
      if (saveError.code === 'TOKEN_INVALID') return onInvalid(saveError);
      setErrors(apiFieldErrors(saveError));
      setError(saveError);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4.5">
      {error && <ErrorMessage>{error.message}</ErrorMessage>}
      <FormField
        label="Contraseña nueva"
        hint={errors.password ? undefined : PASSWORD_POLICY_MESSAGE}
        {...bind('password')}
      />
      <FormField label="Repite la contraseña nueva" {...bind('confirm')} />
      <button type="submit" disabled={saving} className="btn btn-primary">
        {saving ? 'Guardando…' : 'Guardar contraseña'}
      </button>
    </form>
  );
}

export function ResetPasswordPage() {
  const { token } = useParams();
  const { user, setUser } = useAuth();
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    checkPasswordReset(token)
      .then(() => active && setStatus('ready'))
      .catch((checkError) => active && setError(checkError));
    return () => {
      active = false;
    };
  }, [token]);

  function handleDone() {
    setStatus('done');
    // El cambio cierra todas las sesiones, también la de este navegador
    if (user) setUser(null);
  }

  return (
    <AccountCard title="Contraseña nueva">
      {error ? (
        <>
          <ErrorMessage>{error.message}</ErrorMessage>
          <Link to="/forgotPassword" className="btn btn-primary">
            Pedir otro enlace
          </Link>
        </>
      ) : status === 'done' ? (
        <>
          <p role="status">
            Tu contraseña se cambió y se cerraron tus sesiones abiertas. Ya puedes entrar con la
            nueva.
          </p>
          <Link to="/login" className="btn btn-primary">
            Iniciar sesión
          </Link>
        </>
      ) : status === 'checking' ? (
        <p role="status" className="text-muted">
          Comprobando el enlace…
        </p>
      ) : (
        <PasswordForm token={token} onDone={handleDone} onInvalid={setError} />
      )}
    </AccountCard>
  );
}
