import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotificationInbox, markNotificationsRead, refreshInbox, type NotificationItem } from './useNotificationInbox';
import { safeNotificationPath } from './pushClient';
import PushSettings from './PushSettings';
import ActiveAlerts from './ActiveAlerts';

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const inbox = useNotificationInbox(page);
  const { user } = useAuth();
  const navigate = useNavigate();
  const markAll = async () => {
    setBusy(true);
    try { await markNotificationsRead({ all: true }); }
    catch { /* Shared HTTP client displays the error. */ }
    finally { setBusy(false); }
  };
  const visit = async (item: NotificationItem) => {
    setBusy(true);
    try { if (!item.readAt) await markNotificationsRead({ ids: [item.id] }); navigate(safeNotificationPath(item.url)); }
    catch { /* Keep the item visible if saving the read state fails. */ }
    finally { setBusy(false); }
  };
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-xl font-semibold text-gray-900">Notifications</h1><p className="text-sm text-gray-500 mt-1">{inbox.unreadCount} unread · Your personal inbox</p></div>
      <button type="button" onClick={() => void markAll()} disabled={busy || inbox.unreadCount === 0} className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50">Mark all as read</button>
    </div>
    <PushSettings />
    <section className="rounded-lg border border-gray-200 bg-white overflow-hidden" aria-label="Personal notifications">
      {inbox.loading && <p className="p-6 text-sm text-gray-500">Loading notifications…</p>}
      {inbox.error && <div role="alert" className="p-6 text-sm text-red-600">Could not load notifications. <button type="button" onClick={refreshInbox} className="underline">Retry</button></div>}
      {!inbox.loading && !inbox.error && inbox.items.length === 0 && <div className="flex flex-col items-center gap-2 p-10 text-gray-500"><Bell size={24} /><p className="text-sm">No notifications yet.</p></div>}
      <ul className="divide-y divide-gray-100">{inbox.items.map(item => <li key={item.id}>
        <button type="button" aria-label={`Open: ${item.title}`} onClick={() => void visit(item)} disabled={busy} className={`block w-full px-5 py-4 text-left hover:bg-gray-50 disabled:opacity-60 ${item.readAt ? '' : 'bg-indigo-50/50'}`}>
          <span className="flex justify-between gap-3 text-sm"><span className="font-semibold text-gray-800">{item.title}</span>{!item.readAt && <span className="shrink-0 text-xs text-indigo-600">Unread</span>}</span>
          <span className="block mt-1 text-sm text-gray-600 whitespace-pre-wrap">{item.body}</span>
          <time dateTime={item.createdAt} className="block mt-2 text-xs text-gray-400">{new Date(item.createdAt).toLocaleString()}</time>
        </button>
      </li>)}</ul>
      {(page > 1 || inbox.total > 20) && <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-sm">
        <button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="disabled:opacity-40">Previous</button>
        <span>Page {page} of {Math.max(1, Math.ceil(inbox.total / 20))}</span>
        <button type="button" disabled={page * 20 >= inbox.total} onClick={() => setPage(value => value + 1)} className="disabled:opacity-40">Next</button>
      </div>}
    </section>
    {['Admin', 'PMO', 'PM', 'Project Manager'].includes(user?.role ?? '') && <ActiveAlerts />}
  </div>;
}
