import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'react-hot-toast';
import api from '../lib/api';
import { forgetPushOnLogout, syncPushSubscription } from '../features/notifications/pushClient';
import type { AuthContextValue, Permission, User } from './authTypes';

const AuthContext = createContext<AuthContextValue | null>(null);

export const RESOURCE_ROUTES: Record<string, string> = {
  dashboard: '/',
  projects: '/projects',
  employees: '/employees',
  allocations: '/allocations',
  claims: '/claims',
  availability: '/availability',
  'skill-dashboard': '/skill-dashboard',
  'my-allocations': '/my-allocations',
  raid: '/raid',
  pnl: '/pnl',
  milestones: '/milestones',
  'weekly-reports': '/weekly-reports',
  actions: '/actions',
  checklist: '/project-health',
  contracts: '/contracts',
  payments: '/payments',
  budgets: '/budgets',
  expenses: '/expenses',
  logwork: '/logwork',
  rbac: '/settings',
};

type AuthProviderProps = { children: ReactNode };

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  const clearSession = useCallback(() => {
    setUser(null);
    setPermissions([]);
    setIsAuthenticated(false);
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const res = await api.get('/api/auth/me');
      setUser(res.data.user);
      setPermissions(res.data.permissions || []);
      setIsAuthenticated(true);
      void syncPushSubscription();
    } catch (error) {
      if ((error as { response?: { status?: number } } | null)?.response?.status === 401) void forgetPushOnLogout(false);
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => { loadSession(); }, [loadSession]);

  useEffect(() => {
    const handler = () => {
      if (isAuthenticated) toast.error('Session expired. Please log in again.', { id: 'session-expired' });
      void forgetPushOnLogout(false);
      clearSession();
    };
    window.addEventListener('lumina:session-expired', handler);
    return () => window.removeEventListener('lumina:session-expired', handler);
  }, [isAuthenticated, clearSession]);

  const login = (userData: User, perms: Permission[] | undefined) => {
    setUser(userData);
    setPermissions(perms || []);
    setIsAuthenticated(true);
    void syncPushSubscription();
  };

  const logout = async () => {
    clearSession();
    await forgetPushOnLogout();
    await api.post('/api/auth/logout', {}).catch(() => {});
  };

  const can = useCallback(
    (resource: string, action: string = 'read'): boolean => {
      if (!user) return false;
      if (permissions.some(p => p.resource === '*' && p.action === action)) return true;
      if (permissions.some(p => p.resource === '*' && p.action === 'write')) return true;
      return permissions.some(
        p => p.resource === resource && (p.action === action || p.action === 'write')
      );
    },
    [permissions, user]
  );

  const isAdmin = user?.role === 'Admin';

  const value: AuthContextValue = {
    user, permissions, isLoading, isAuthenticated,
    login, logout, can, isAdmin,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
