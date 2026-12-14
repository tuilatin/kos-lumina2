import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../lib/api';
import { safeNotificationPath } from './pushClient';

export default function ActiveAlerts() {
  const [items, setItems] = useState<{ id: string; type: string; title: string; description: string; link: string }[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/api/notifications/alerts', { signal: controller.signal }).then(({ data }) => { if (!controller.signal.aborted) { setItems(data.items); setStatus('ready'); } })
      .catch(() => { if (!controller.signal.aborted) setStatus('error'); });
    return () => controller.abort();
  }, [revision]);
  return <details className="rounded-lg border border-gray-200 bg-white p-4">
    <summary className="cursor-pointer text-sm font-semibold text-gray-700">Active project alerts ({items.length})</summary>
    <p className="mt-2 text-xs text-gray-500">Current claims, overdue milestones and high risks. These are separate from your unread inbox.</p>
    {status === 'loading' && <p className="mt-3 text-sm text-gray-500">Loading alerts…</p>}
    {status === 'error' && <p className="mt-3 text-sm text-red-600">Could not load alerts. <button type="button" className="underline" onClick={() => setRevision(value => value + 1)}>Reload alerts</button></p>}
    <ul className="mt-3 divide-y divide-gray-100">{items.map(item => <li key={`${item.type}:${item.id}`}><Link to={safeNotificationPath(item.link)} className="block py-3 text-sm"><span className="font-medium text-gray-800">{item.title}</span><span className="block mt-1 text-xs text-gray-500">{item.description}</span></Link></li>)}</ul>
  </details>;
}
