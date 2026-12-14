/**
 * Shared domain types for Lumina web.
 *
 * Re-exported from AuthContext so consumers can do:
 *   import type { User, Permission } from '../context/AuthContext';
 */

export type Role = 'Admin' | 'Member' | string;

export interface User {
  id: string | number;
  fullName: string;
  email?: string;
  role: Role;
  jobTitle?: string | null;
  level?: string | null;
}

export interface Permission {
  resource: string;
  action: 'read' | 'write' | 'delete' | string;
}

export interface AuthContextValue {
  user: User | null;
  permissions: Permission[];
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (user: User, perms: Permission[]) => void;
  logout: () => Promise<void>;
  can: (resource: string, action?: string) => boolean;
  isAdmin: boolean;
}
