import { useEffect, useState } from 'react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string;
  readAt: string | null;
  createdAt: string;
}
interface Inbox { items: NotificationItem[]; unreadCount: number; total: number }
const emptyInbox: Inbox = { items: [], unreadCount: 0, total: 0 };
const CHANGED = 'lumina:notifications-changed';
export const refreshInbox = () => window.dispatchEvent(new Event(CHANGED));
export async function markNotificationsRead(body: { ids: string[] } | { all: true }) {
  await api.post('/api/notifications/read', body);
  refreshInbox();
}
export function useNotificationInbox(page = 1, pageSize = 20) {
  const { user } = useAuth();
  const owner = String(user?.id ?? '');
  const [state, setState] = useState<{ owner: string; inbox: Inbox; loading: boolean; error: boolean }>({ owner: '', inbox: emptyInbox, loading: true, error: false });
  useEffect(() => {
    if (!owner) return;
    let alive = true;
    let controller: AbortController | undefined;
    const fetchInbox = async () => {
      controller?.abort();
      const requestController = new AbortController(); controller = requestController;
      try {
        const { data } = await api.get<Inbox>('/api/notifications', { params: { page, pageSize }, signal: requestController.signal });
        if (alive && !requestController.signal.aborted) setState({ owner, inbox: data, loading: false, error: false });
      } catch {
        if (alive && !requestController.signal.aborted) setState(previous => ({ owner, inbox: previous.owner === owner ? previous.inbox : emptyInbox, loading: false, error: true }));
      }
    };
    const refresh = () => { void fetchInbox(); };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const onPush = (event: MessageEvent) => { if (event.data?.type === 'lumina:notification') refresh(); };
    refresh();
    const interval = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 60000);
    window.addEventListener('focus', refresh);
    window.addEventListener(CHANGED, refresh);
    document.addEventListener('visibilitychange', onVisible);
    const worker = navigator.serviceWorker;
    worker?.addEventListener('message', onPush);
    return () => {
      alive = false; controller?.abort(); clearInterval(interval);
      window.removeEventListener('focus', refresh); window.removeEventListener(CHANGED, refresh);
      document.removeEventListener('visibilitychange', onVisible); worker?.removeEventListener('message', onPush);
    };
  }, [owner, page, pageSize]);
  return state.owner === owner ? { ...state.inbox, loading: state.loading, error: state.error } : { ...emptyInbox, loading: true, error: false };
}
