import { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, LayoutDashboard, Users, Briefcase, ClipboardList,
  ShieldAlert, DollarSign, Milestone, CalendarCheck, Zap, ListChecks,
  FileSignature, CreditCard, PiggyBank, Receipt, Clock,
  BarChart2, User, Settings, LogOut, TrendingUp, Award,
} from 'lucide-react';

type NavItem = {
  name: string;
  path: string;
  resource: string;
  icon: ReactNode;
};

type NavGroup = { label: string; items: NavItem[] };

const ALL_ITEMS: NavGroup[] = [
  {
    label: 'Overview', items: [
      { name: 'Dashboard', path: '/', resource: 'dashboard', icon: <Home size={16} /> },
    ],
  },
  {
    label: 'Management', items: [
      { name: 'Projects', path: '/projects', resource: 'projects', icon: <LayoutDashboard size={16} /> },
      { name: 'Employees', path: '/employees', resource: 'employees', icon: <Users size={16} /> },
    ],
  },
  {
    label: 'Resource Planning', items: [
      { name: 'Allocations', path: '/allocations', resource: 'allocations', icon: <Briefcase size={16} /> },
      { name: 'Alloc Claims', path: '/claims', resource: 'claims', icon: <ClipboardList size={16} /> },
      { name: 'Availability', path: '/availability', resource: 'availability', icon: <BarChart2 size={16} /> },
      { name: 'Skill Dashboard', path: '/skill-dashboard', resource: 'skill-dashboard', icon: <Award size={16} /> },
      { name: 'My Allocations', path: '/my-allocations', resource: 'my-allocations', icon: <User size={16} /> },
    ],
  },
  {
    label: 'PMO Tracking', items: [
      { name: 'RAID Log', path: '/raid', resource: 'raid', icon: <ShieldAlert size={16} /> },
      { name: 'PnL Reports', path: '/pnl', resource: 'pnl', icon: <DollarSign size={16} /> },
      { name: 'Milestones', path: '/milestones', resource: 'milestones', icon: <Milestone size={16} /> },
      { name: 'Weekly Reports', path: '/weekly-reports', resource: 'weekly-reports', icon: <CalendarCheck size={16} /> },
      { name: 'Action Center', path: '/actions', resource: 'actions', icon: <Zap size={16} /> },
      { name: 'Project Health', path: '/project-health', resource: 'checklist', icon: <ListChecks size={16} /> },
    ],
  },
  {
    label: 'Finance', items: [
      { name: 'Contracts', path: '/contracts', resource: 'contracts', icon: <FileSignature size={16} /> },
      { name: 'Payments', path: '/payments', resource: 'payments', icon: <CreditCard size={16} /> },
      { name: 'Budgets', path: '/budgets', resource: 'budgets', icon: <PiggyBank size={16} /> },
      { name: 'Expenses', path: '/expenses', resource: 'expenses', icon: <Receipt size={16} /> },
      { name: 'Logwork', path: '/logwork', resource: 'logwork', icon: <Clock size={16} /> },
    ],
  },
  {
    label: 'Business Dev', items: [
      { name: 'CRM Pipeline', path: '/crm', resource: 'crm', icon: <TrendingUp size={16} /> },
    ],
  },
];

export default function Sidebar() {
  const { can, isAdmin, user, logout } = useAuth();

  const visibleGroups: NavGroup[] = ALL_ITEMS
    .map(group => ({
      ...group,
      items: group.items.filter(item => can(item.resource, 'read')),
    }))
    .filter(group => group.items.length > 0);

  return (
    <div className="w-14 md:w-56 h-screen bg-[#f3f4f6] border-r border-[#e5e7eb] flex flex-col shrink-0 sticky top-0">
      <div className="h-14 flex items-center justify-center md:justify-start px-2 md:px-4 font-bold text-gray-800 border-b border-[#e5e7eb]">
        <span className="md:hidden" aria-hidden="true">L</span><span className="sr-only md:not-sr-only">Lumina</span>
      </div>
      <div className="flex-1 py-2 px-2 flex flex-col overflow-y-auto">
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-1">
            <div className="hidden md:block text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1 px-2 mt-3">
              {group.label}
            </div>
            {group.items.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                title={item.name}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-center md:justify-start gap-2 px-2 py-3 md:py-1.5 rounded-md font-medium transition-all ${
                    isActive
                      ? 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.1)] text-gray-900'
                      : 'text-gray-600 hover:bg-gray-200/60 hover:text-gray-900'
                  }`
                }
              >
                <span className="text-gray-400 shrink-0">{item.icon}</span>
                <span className="sr-only md:not-sr-only md:truncate text-[13px]">{item.name}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </div>

      <div className="p-2 border-t border-[#e5e7eb] space-y-0.5">
        {isAdmin && (
          <NavLink to="/settings" title="Settings"
            className={({ isActive }) =>
              `flex items-center justify-center md:justify-start gap-2 px-2 py-3 md:py-1.5 w-full rounded-md text-[13px] font-medium transition-colors ${isActive ? 'bg-white shadow text-indigo-700' : 'text-gray-600 hover:bg-gray-200/60'}`
            }>
            <Settings size={16} className="text-gray-400" /><span className="sr-only md:not-sr-only">Settings</span>
          </NavLink>
        )}
        <div className="flex items-center justify-center md:justify-start gap-2 md:px-2 py-2 mt-1 border-t border-gray-200">
          <div className="hidden md:flex w-7 h-7 rounded-full bg-indigo-100 items-center justify-center text-xs font-bold text-indigo-600 shrink-0">
            {user?.fullName?.charAt(0) || '?'}
          </div>
          <div className="hidden md:block flex-1 min-w-0">
            <p className="text-[12px] font-semibold text-gray-800 truncate">{user?.fullName}</p>
            <p className="text-[10px] text-gray-400 truncate">{user?.role || 'Member'}</p>
          </div>
          <button onClick={logout} title="Logout" className="p-3 md:p-0 text-gray-400 hover:text-red-500 transition-colors">
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
