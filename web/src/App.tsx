import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import PermissionGate from './components/common/PermissionGate';
import MainLayout from './components/layout/MainLayout';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Employees from './pages/Employees';
import Allocations from './pages/Allocations';
import AllocationClaims from './pages/AllocationClaims';
import RaidTracker from './pages/RaidTracker';
import PnlReports from './pages/PnlReports';
import Milestones from './pages/Milestones';
import WeeklyReports from './pages/WeeklyReports';
import ActionCenter from './pages/ActionCenter';
import Contracts from './pages/Contracts';
import Payments from './pages/Payments';
import Budgets from './pages/Budgets';
import Expenses from './pages/Expenses';
import Logwork from './pages/Logwork';
import Availability from './pages/Availability';
import SkillDashboard from './pages/SkillDashboard';
import CapabilityGroupDetailPage from './pages/CapabilityGroupDetailPage';
import FrameworkManagementPage from './pages/FrameworkManagementPage';
import MyAllocations from './pages/MyAllocations';
import ProjectHealth from './pages/ProjectHealth';
import RbacManager from './pages/RbacManager';
import CrmPipeline from './pages/CrmPipeline';
import NotificationsPage from './features/notifications/NotificationsPage';
import type { User, Permission } from './context/authTypes';

function PrivateRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <div className="h-screen w-full flex items-center justify-center bg-[#f3f4f6] text-sm text-gray-400">Loading session...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function LoginRoute() {
  const { isAuthenticated, isLoading, login } = useAuth();
  if (isLoading) return <div className="h-screen w-full flex items-center justify-center bg-[#f3f4f6] text-sm text-gray-400">Loading session...</div>;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return (
    <Login
      setAuthState={(state: { user: User; permissions: Permission[] }) =>
        login(state.user, state.permissions)
      }
    />
  );
}

type PermissionRouteProps = {
  resource: string;
  children: ReactNode;
};

const P = ({ resource, children }: PermissionRouteProps) => (
  <PermissionGate resource={resource}>{children}</PermissionGate>
);

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route element={<PrivateRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/projects" element={<P resource="projects"><Projects /></P>} />
          <Route path="/projects/:id" element={<P resource="projects"><ProjectDetail /></P>} />
          <Route path="/employees" element={<P resource="employees"><Employees /></P>} />
          <Route path="/allocations" element={<P resource="allocations"><Allocations /></P>} />
          <Route path="/claims" element={<P resource="claims"><AllocationClaims /></P>} />
          <Route path="/availability" element={<P resource="availability"><Availability /></P>} />
          <Route path="/skill-dashboard" element={<P resource="skill-dashboard"><SkillDashboard /></P>} />
          <Route path="/skill-dashboard/framework" element={<P resource="skill-dashboard"><FrameworkManagementPage /></P>} />
          <Route path="/skill-dashboard/groups/:groupId" element={<P resource="skill-dashboard"><CapabilityGroupDetailPage /></P>} />
          <Route path="/my-allocations" element={<P resource="my-allocations"><MyAllocations /></P>} />
          <Route path="/raid" element={<P resource="raid"><RaidTracker /></P>} />
          <Route path="/pnl" element={<P resource="pnl"><PnlReports /></P>} />
          <Route path="/milestones" element={<P resource="milestones"><Milestones /></P>} />
          <Route path="/weekly-reports" element={<P resource="weekly-reports"><WeeklyReports /></P>} />
          <Route path="/actions" element={<P resource="actions"><ActionCenter /></P>} />
          <Route path="/project-health" element={<P resource="checklist"><ProjectHealth /></P>} />
          <Route path="/contracts" element={<P resource="contracts"><Contracts /></P>} />
          <Route path="/payments" element={<P resource="payments"><Payments /></P>} />
          <Route path="/budgets" element={<P resource="budgets"><Budgets /></P>} />
          <Route path="/expenses" element={<P resource="expenses"><Expenses /></P>} />
          <Route path="/logwork" element={<P resource="logwork"><Logwork /></P>} />
          <Route path="/crm" element={<P resource="crm"><CrmPipeline /></P>} />
          <Route path="/settings" element={<RbacManager />} />
          <Route path="/settings/rbac" element={<Navigate to="/settings" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Toaster position="top-right" />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
