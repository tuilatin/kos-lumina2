import { useEffect, useState } from 'react';
import api from '../../lib/api';
import { currentSubscription, detectPushSupport, enablePush, disablePush } from './pushClient';
import PushSetupGuide from './PushSetupGuide';

interface PushConfig { enabled: boolean; publicKey: string | null }
export default function PushSettings() {
  const [support] = useState(detectPushSupport);
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { data } = await api.get<PushConfig>('/api/push/config');
        const subscription = support === 'supported' ? await currentSubscription() : null;
        if (alive) { setConfig(data); setEnabled(Boolean(subscription)); setError(''); }
      } catch { if (alive) setError('Could not load notification settings.'); }
    };
    void load(); return () => { alive = false; };
  }, [support, revision]);
  const run = async (action: 'enable' | 'disable' | 'test') => {
    setBusy(true); setError(''); setMessage('');
    try {
      if (action === 'enable' && config?.publicKey) { await enablePush(config.publicKey); setEnabled(true); setMessage('Notifications enabled on this device.'); }
      if (action === 'disable') { await disablePush(); setEnabled(false); setMessage('Notifications disabled on this device.'); }
      if (action === 'test') { await api.post('/api/push/test', {}); setMessage('Test queued for your registered devices. It may take a few seconds.'); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update push notifications.'); }
    finally { setBusy(false); }
  };
  let explanation = enabled ? 'This device is registered for notifications.' : 'Receive a notification on this device when something needs your attention.';
  if (support === 'needs-install') explanation = 'On iPhone or iPad, add Lumina to your Home Screen, then open it there to enable notifications (iOS/iPadOS 16.4 or later).';
  if (support === 'insecure') explanation = 'Push notifications require a secure HTTPS connection.';
  if (support === 'unsupported') explanation = 'This browser does not support push notifications. Your inbox is still available here.';
  if (config && !config.enabled) explanation = 'Device notifications are not enabled on the server yet. Your inbox is still available here.';
  return <section className="rounded-lg border border-gray-200 bg-white p-4" aria-label="Device notifications">
    <h2 className="text-sm font-semibold text-gray-800">Device notifications</h2>
    <p className="mt-1 text-sm text-gray-500">{explanation}</p>
    {!config && !error && <p className="mt-2 text-sm text-gray-500">Loading settings…</p>}
    {config?.enabled && support === 'supported' && <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => void run(enabled ? 'disable' : 'enable')} className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">{enabled ? 'Turn off on this device' : 'Enable on this device'}</button>
      {enabled && <button type="button" disabled={busy} onClick={() => void run('test')} className="rounded-md border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">Send test notification</button>}
    </div>}
    {error && <p role="alert" className="mt-2 text-sm text-red-600">{error} {!config && <button type="button" onClick={() => setRevision(value => value + 1)} className="underline">Reload settings</button>}</p>}
    {message && <p role="status" className="mt-2 text-sm text-green-700">{message}</p>}
    {config?.enabled && (support === 'supported' || support === 'needs-install') && <PushSetupGuide />}
  </section>;
}
