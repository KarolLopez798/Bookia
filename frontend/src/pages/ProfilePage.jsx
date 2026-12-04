// Perfil de la cuenta (FR-006, US1 escenarios 4 y 5): datos, nombre visible y contraseña.
// Lo usan /me (lector, con sus accesos) y /account (librería y administración).
import { useState } from 'react';
import { Link } from 'react-router';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FormField } from '../components/FormField.jsx';
import { NotificationSettings } from '../components/NotificationSettings.jsx';
import { Toast } from '../components/Toast.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useToast } from '../hooks/useToast.js';
import * as authService from '../services/authService.js';
import {
  PASSWORD_POLICY_MESSAGE,
  ROLE_LABELS,
  apiFieldErrors,
  validatePasswordChange,
} from '../utils/accountForms.js';

const CARD = 'flex flex-col gap-4 rounded-md border border-line bg-white p-6 sm:p-7';
const SUBMIT = 'btn btn-primary self-start';

// Secciones del lector: con `to` ya existen; las demás llegan en los módulos siguientes
const READER_SECTIONS = [
  { label: 'Favoritos', to: '/me/favorites' },
  { label: 'Reservas', to: '/me/reservations' },
  { label: 'Reseñas publicadas', to: '/me/reviews' },
  { label: 'Solicitar cuenta de librería', to: '/me/storeApplication' },
];

function NameForm({ user, onSaved }) {
  const [name, setName] = useState(user.name);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (!name.trim())
      return setError({ details: [{ field: 'name', message: 'El nombre es obligatorio' }] });
    setSaving(true);
    try {
      onSaved(await authService.updateProfile({ name: name.trim() }), 'Nombre actualizado');
    } catch (saveError) {
      setError(saveError);
    } finally {
      setSaving(false);
    }
  }

  const byField = apiFieldErrors(error);
  return (
    <form onSubmit={handleSubmit} noValidate className={CARD} aria-labelledby="name-title">
      <h2 id="name-title" className="font-display text-2xl font-medium">
        Nombre visible
      </h2>
      {error && !byField.name && <ErrorMessage>{error.message}</ErrorMessage>}
      <FormField
        label="Nombre visible"
        name="name"
        autoComplete="name"
        value={name}
        error={byField.name}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" disabled={saving} className={SUBMIT}>
        {saving ? 'Guardando…' : 'Guardar nombre'}
      </button>
    </form>
  );
}

const EMPTY_PASSWORDS = { current_password: '', new_password: '', confirm: '' };

function PasswordForm({ onSaved }) {
  const [fields, setFields] = useState(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const bind = (name) => ({
    name,
    type: 'password',
    value: fields[name],
    error: errors[name],
    onChange: (event) => setFields((current) => ({ ...current, [name]: event.target.value })),
  });

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    const clientErrors = validatePasswordChange(fields);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;
    setSaving(true);
    try {
      const { current_password, new_password } = fields;
      await authService.changePassword({ current_password, new_password });
      setFields(EMPTY_PASSWORDS);
      onSaved(null, 'Contraseña actualizada. Se han cerrado tus otras sesiones.');
    } catch (saveError) {
      const byField = apiFieldErrors(saveError);
      setErrors(byField);
      if (Object.keys(byField).length === 0) setError(saveError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={CARD} aria-labelledby="password-title">
      <h2 id="password-title" className="font-display text-2xl font-medium">
        Contraseña
      </h2>
      {error && <ErrorMessage>{error.message}</ErrorMessage>}
      <FormField
        label="Contraseña actual"
        autoComplete="current-password"
        {...bind('current_password')}
      />
      <FormField
        label="Contraseña nueva"
        autoComplete="new-password"
        hint={errors.new_password ? undefined : PASSWORD_POLICY_MESSAGE}
        {...bind('new_password')}
      />
      <FormField
        label="Repite la contraseña nueva"
        autoComplete="new-password"
        {...bind('confirm')}
      />
      <button type="submit" disabled={saving} className={SUBMIT}>
        {saving ? 'Guardando…' : 'Cambiar contraseña'}
      </button>
    </form>
  );
}

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  function handleSaved(updatedUser, message) {
    if (updatedUser) setUser(updatedUser);
    toast.show(message);
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-4xl leading-tight font-medium">
        {user.role === 'user' ? 'Mi perfil' : 'Mi cuenta'}
      </h1>

      <section aria-labelledby="account-title" className={CARD}>
        <h2 id="account-title" className="font-display text-2xl font-medium">
          Datos de la cuenta
        </h2>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className="font-bold">Nombre</dt>
          <dd>{user.name}</dd>
          <dt className="font-bold">Correo</dt>
          <dd className="break-all">
            {user.email}
            {user.email_verified === false && (
              <span className="ml-2 rounded-full bg-warn-bg px-2.5 py-0.5 text-sm font-bold whitespace-nowrap text-warn-fg">
                Sin confirmar
              </span>
            )}
          </dd>
          <dt className="font-bold">Tipo de cuenta</dt>
          <dd>{ROLE_LABELS[user.role] ?? user.role}</dd>
        </dl>
      </section>

      {user.role === 'user' && (
        <section aria-labelledby="sections-title" className={CARD}>
          <h2 id="sections-title" className="font-display text-2xl font-medium">
            Mi actividad
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {READER_SECTIONS.map(({ label, to }) =>
              to ? (
                <li key={label}>
                  <Link
                    to={to}
                    className="block rounded-md border-2 border-navy px-4 py-3 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy"
                  >
                    {label}
                  </Link>
                </li>
              ) : (
                <li
                  key={label}
                  aria-disabled="true"
                  className="rounded-md border-2 border-dashed border-line px-4 py-3 text-muted"
                >
                  {label} <span className="text-sm">(próximamente)</span>
                </li>
              ),
            )}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <NameForm key={user.name} user={user} onSaved={handleSaved} />
        <PasswordForm onSaved={handleSaved} />
      </div>

      <NotificationSettings email={user.email} onSaved={toast.show} className={CARD} />

      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
