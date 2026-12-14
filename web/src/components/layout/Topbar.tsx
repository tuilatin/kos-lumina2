import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ChevronRight } from 'lucide-react';
import NotificationBell from '../../features/notifications/NotificationBell';

const ROUTE_LABELS: Record<string, string> = {
  '/': 'Dashboard',
  '/projects': 'Projects',
  '/employees': 'Employees',
  '/allocations': 'Allocations',
  '/claims': 'Allocation Claims',
  '/availability': 'Availability',
  '/skill-dashboard': 'Skill Dashboard',
  '/my-allocations': 'My Allocations',
  '/raid': 'RAID Log',
  '/pnl': 'PnL Reports',
  '/milestones': 'Milestones',
  '/weekly-reports': 'Weekly Reports',
  '/actions': 'Action Center',
  '/project-health': 'Project Health',
  '/contracts': 'Contracts',
  '/payments': 'Payments',
  '/budgets': 'Budgets',
  '/expenses': 'Expenses',
  '/logwork': 'Logwork',
  '/crm': 'CRM Pipeline',
  '/settings': 'Settings',
  '/notifications': 'Notifications',
};

const GROUP_LABELS: Record<string, string> = {
  '/': 'Overview',
  '/projects': 'Management', '/employees': 'Management',
  '/allocations': 'Resource Planning', '/claims': 'Resource Planning',
  '/availability': 'Resource Planning', '/skill-dashboard': 'Resource Planning', '/my-allocations': 'Resource Planning',
  '/raid': 'PMO Tracking', '/pnl': 'PMO Tracking', '/milestones': 'PMO Tracking',
  '/weekly-reports': 'PMO Tracking', '/actions': 'PMO Tracking', '/project-health': 'PMO Tracking',
  '/contracts': 'Finance', '/payments': 'Finance', '/budgets': 'Finance',
  '/expenses': 'Finance', '/logwork': 'Finance',
  '/crm': 'Business Dev',
  '/settings': 'Settings',
  '/notifications': 'Workspace',
};

export default function Topbar() {
  const location = useLocation();
  const { user } = useAuth();

  const basePath = '/' + location.pathname.split('/').slice(1, 2).join('/');
  const isDynamic = location.pathname.split('/').length > 2;

  const pageLabel =
    ROUTE_LABELS[location.pathname] ||
    ROUTE_LABELS[basePath + 's'] ||
    ROUTE_LABELS[basePath] ||
    'Page';
  const groupLabel = GROUP_LABELS[location.pathname] || GROUP_LABELS[basePath] || 'Lumina';
  const dynamicLabel = location.pathname.startsWith('/skill-dashboard/groups/')
    ? 'Capability Group Details'
    : location.pathname.startsWith('/skill-dashboard/framework')
      ? 'Framework Management'
      : 'Detail';

  return (
    <header className="h-12 bg-white border-b border-[#e5e7eb] flex items-center justify-between gap-2 px-3 sm:px-5 sticky top-0 z-10 w-full shrink-0">
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        <span className="hidden sm:inline text-gray-400 font-medium">{groupLabel}</span>
        <ChevronRight size={14} className="hidden sm:block text-gray-300 shrink-0" />
        {isDynamic ? (
          <>
            <Link
              to={basePath}
              className="truncate font-medium text-gray-500 hover:text-indigo-600 transition-colors"
            >
              {pageLabel}
            </Link>
            <ChevronRight size={14} className="text-gray-300 shrink-0" />
            <span className="truncate font-semibold text-gray-800">{dynamicLabel}</span>
          </>
        ) : (
          <span className="truncate font-semibold text-gray-800">{pageLabel}</span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3 relative">
        <NotificationBell />

        <div className="h-5 w-px bg-gray-200 ml-1" />

        {user && (
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-bold text-xs">
              {user.fullName?.charAt(0) || '?'}
            </div>
            <div className="hidden sm:flex flex-col leading-none">
              <span className="text-xs font-semibold text-gray-700">{user.fullName}</span>
              <span className="text-[10px] text-gray-400">{user.role || 'Member'}</span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
