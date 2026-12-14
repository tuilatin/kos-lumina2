import { ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ShieldOff } from 'lucide-react';

export interface PermissionGateProps {
  resource: string;
  action?: string;
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Wraps any content with a permission check.
 * Usage: <PermissionGate resource="raid" action="read">...</PermissionGate>
 */
export default function PermissionGate({ resource, action = 'read', fallback = null, children }: PermissionGateProps) {
  const { can, isLoading } = useAuth();
  if (isLoading) return null;
  if (!can(resource, action)) {
    if (fallback) return <>{fallback}</>;
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-400">
        <ShieldOff size={40} className="mb-3 text-gray-300" />
        <p className="font-semibold text-gray-500">Access Denied</p>
        <p className="text-sm mt-1">You don't have permission to view this page.</p>
      </div>
    );
  }
  return <>{children}</>;
}
