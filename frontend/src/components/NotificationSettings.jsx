// Sección «Avisos» del perfil (V3, FR-007): correo y notificaciones de este navegador. Los avisos
// dentro de Bookia no se pueden apagar
import { useState } from 'react';
import { useNotificationSettings } from '../hooks/useNotificationSettings.js';
import { isPushBlocked, isPushSupported } from '../utils/browserPush.js';
import { describeBrowser } from '../utils/describeBrowser.js';
import { formatDateTime } from '../utils/formatDate.js';
import { ErrorMessage } from './ErrorMessage.jsx';

const CHECK_LABEL = 'flex items-start gap-2.5 font-semibold';

function pushHint({ settings, blocked }) {
  if (!settings.push_public_key) return 'No están disponibles por ahora.';
  if (!isPushSupported()) {
    return 'Este navegador no las admite. En iPhone y iPad, añade primero Bookia a la pantalla de inicio.';
  }
  if (blocked) {
    return 'Este navegador tiene bloqueadas las notificaciones de Bookia. Permítelas en los ajustes del sitio para activarlas.';
  }
  return 'Un aviso en este equipo aunque no tengas Bookia abierta. Se activa en cada navegador.';
}

/** `onSaved(mensaje)`: aviso de confirmación de la página. */
export function NotificationSettings({ email, onSaved, className }) {
  const { settings, here, busy, error, setEmail, enablePush, disablePush, removeBrowser } =
    useNotificationSettings();
  const [blocked, setBlocked] = useState(isPushBlocked);

  async function toggleEmail(event) {
    const on = event.target.checked;
    if (await setEmail(on))
      onSaved(on ? 'Avisos por correo activados' : 'Avisos por correo apagados');
  }

  async function togglePush(event) {
    const on = event.target.checked;
    const done = on ? await enablePush() : await disablePush();
    setBlocked(isPushBlocked());
    if (done) onSaved(on ? 'Este navegador te avisará' : 'Este navegador ya no te avisará');
  }

  const canPush = settings?.push_public_key && isPushSupported() && !blocked;
  return (
    <section aria-labelledby="notices-title" className={className}>
      <h2 id="notices-title" className="font-display text-2xl font-medium">
        Avisos
      </h2>
      <p className="text-muted">
        Siempre verás tus avisos en la campana de Bookia. También puedes recibirlos así:
      </p>
      {error && <ErrorMessage>{error.message}</ErrorMessage>}
      {!settings && !error && (
        <p role="status" className="text-muted">
          Cargando tus avisos…
        </p>
      )}
      {settings && (
        <>
          <div className="flex flex-col gap-1">
            <label className={CHECK_LABEL}>
              <input
                type="checkbox"
                checked={settings.email && settings.email_available}
                disabled={busy || !settings.email_available}
                onChange={toggleEmail}
                aria-describedby="email-hint"
                className="mt-0.5 size-5 flex-none accent-navy"
              />
              Por correo
            </label>
            <p id="email-hint" className="pl-7.5 text-sm break-words text-muted">
              {settings.email_available ? `En ${email}.` : 'No están disponibles por ahora.'}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label className={CHECK_LABEL}>
              <input
                type="checkbox"
                checked={here}
                disabled={busy || (!canPush && !here)}
                onChange={togglePush}
                aria-describedby="push-hint"
                className="mt-0.5 size-5 flex-none accent-navy"
              />
              Notificaciones de este navegador
            </label>
            <p id="push-hint" className="pl-7.5 text-sm text-muted">
              {pushHint({ settings, blocked })}
            </p>
          </div>
          {settings.push_subscriptions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-bold">Navegadores que te avisan</h3>
              <ul className="flex flex-col gap-2">
                {settings.push_subscriptions.map((browser) => (
                  <li
                    key={browser.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
                  >
                    <span>
                      {describeBrowser(browser.user_agent)}{' '}
                      <span className="text-sm text-muted">
                        desde el {formatDateTime(browser.created_at)}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeBrowser(browser.id)}
                      aria-label={`Quitar ${describeBrowser(browser.user_agent)}, activado el ${formatDateTime(browser.created_at)}`}
                      className="btn btn-danger btn-sm"
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
