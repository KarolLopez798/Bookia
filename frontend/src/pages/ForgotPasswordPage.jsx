// Pedir el enlace para cambiar la contraseña (/forgotPassword; V3, FR-010). El mensaje es el mismo
// exista o no la cuenta
import { useState } from 'react';
import { Link } from 'react-router';
import { AccountCard } from '../components/AccountCard.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { requestPasswordReset } from '../services/accountService.js';
import { apiFieldErrors } from '../utils/accountForms.js';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setSending(true);
    try {
      setMessage((await requestPasswordReset(email.trim())).message);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setSending(false);
    }
  }

  const byField = apiFieldErrors(error);
  return (
    <AccountCard title="Recuperar contraseña">
      {message ? (
        <p role="status">{message}. El enlace caduca en 1 hora. Mira también en spam.</p>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4.5">
          <p className="text-muted">Te enviaremos un enlace para elegir una contraseña nueva.</p>
          {error && !byField.email && <ErrorMessage>{error.message}</ErrorMessage>}
          <FormField
            label="Correo electrónico"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={byField.email}
          />
          <button type="submit" disabled={sending} className="btn btn-primary">
            {sending ? 'Enviando…' : 'Enviar enlace'}
          </button>
        </form>
      )}
      <Link to="/login" className="self-center font-semibold">
        Volver a iniciar sesión
      </Link>
    </AccountCard>
  );
}
