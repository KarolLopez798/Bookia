// Ajustes de avisos de la cuenta y de este navegador (V3, FR-007)
import { useCallback, useEffect, useState } from 'react';
import * as settingsService from '../services/notificationSettingsService.js';
import { getBrowserSubscription, subscribeBrowser } from '../utils/browserPush.js';

/**
 * `here` dice si este navegador recibe avisos. Las acciones devuelven true si se completaron;
 * activar push devuelve false sin error cuando la persona deniega el permiso.
 */
export function useNotificationSettings() {
  const [settings, setSettings] = useState(null);
  const [here, setHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const [current, subscription] = await Promise.all([
      settingsService.getNotificationSettings(),
      getBrowserSubscription(),
    ]);
    setSettings(current);
    setHere(current.push_subscriptions.some(({ endpoint }) => endpoint === subscription?.endpoint));
  }, []);

  const run = useCallback(async (action) => {
    setBusy(true);
    setError(null);
    try {
      return (await action()) !== false;
    } catch (actionError) {
      setError(actionError);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    run(load);
  }, [run, load]);

  const setEmail = (email) =>
    run(async () => setSettings(await settingsService.updateNotificationSettings({ email })));

  const enablePush = () =>
    run(async () => {
      const subscription = await subscribeBrowser(settings.push_public_key);
      if (!subscription) return false;
      await settingsService.addPushSubscription(subscription.endpoint);
      return load();
    });

  const disablePush = () =>
    run(async () => {
      await settingsService.removeBrowserSubscription();
      await load();
    });

  const removeBrowser = (id) =>
    run(async () => {
      await settingsService.removePushSubscription(id);
      await load();
    });

  return { settings, here, busy, error, setEmail, enablePush, disablePush, removeBrowser };
}
