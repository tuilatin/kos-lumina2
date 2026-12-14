import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useNotificationInbox, markNotificationsRead, refreshInbox, type NotificationItem } from './useNotificationInbox';
import { safeNotificationPath } from './pushClient';

export default function NotificationBell() {
  const inbox = useNotificationInbox(1, 5);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  const visit = async (item: NotificationItem) => {
    setBusy(true);
    try { if (!item.readAt) await markNotificationsRead({ ids: [item.id] }); setOpen(false); navigate(safeNotificationPath(item.url)); }
    catch { /* The shared client reports mutation failures. */ }
    finally { setBusy(false); }
  };
  return <div className="relative" ref={root}>
    <button type="button" ref={toggle} onClick={() => setOpen(value => !value)} aria-label={`Notifications, ${inbox.unreadCount} unread`} aria-expanded={open} aria-controls="notification-bell-panel" className="relative p-1.5 text-gray-500 hover:bg-gray-100 rounded-md">
      <Bell size={17} />
      {inbox.unreadCount > 0 && <span aria-hidden="true" className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold">{inbox.unreadCount > 99 ? '99+' : inbox.unreadCount}</span>}
      {inbox.error && <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-amber-500" title="Notifications could not be refreshed" />}
    </button>
    {open && <div id="notification-bell-panel" className="fixed right-4 top-14 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl" aria-label="Recent notifications">
      <div className="flex justify-between px-4 py-3 border-b border-gray-100 text-sm font-semibold"><span>Notifications</span><span className="text-gray-500">{inbox.unreadCount} unread</span></div>
      {inbox.loading && <p className="p-4 text-sm text-gray-500">Loading notifications…</p>}
      {inbox.error && <div className="p-4 text-sm text-red-600">Could not load notifications. <button type="button" onClick={refreshInbox} className="underline">Retry</button></div>}
      {!inbox.loading && !inbox.error && !inbox.items.length && <p className="p-6 text-sm text-gray-500">No notifications yet.</p>}
      <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
        {inbox.items.map(item => <button type="button" key={item.id} disabled={busy} onClick={() => void visit(item)} className={`block w-full px-4 py-3 text-left hover:bg-gray-50 disabled:opacity-60 ${item.readAt ? '' : 'bg-indigo-50/50'}`}>
          <span className="block text-xs font-semibold text-gray-800">{!item.readAt && <span className="mr-1 text-indigo-600" aria-label="Unread">●</span>}{item.title}</span>
          <span className="block text-xs text-gray-500 mt-1 line-clamp-2">{item.body}</span>
        </button>)}
      </div>
      <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-gray-100 p-3 text-center text-sm font-medium text-indigo-600 hover:bg-indigo-50">View all notifications</Link>
    </div>}
  </div>;
}
