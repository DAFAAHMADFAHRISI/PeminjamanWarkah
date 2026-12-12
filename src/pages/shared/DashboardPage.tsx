import { useAuth } from '@/hooks/useAuth';
import { AdminDashboard } from '@/pages/admin/AdminDashboard';
import { OfficerDashboard } from '@/pages/officer/OfficerDashboard';
import { EmployeeDashboard } from '@/pages/employee/EmployeeDashboard';

export function DashboardPage() {
  const { role } = useAuth();

  if (role === 'admin') return <AdminDashboard />;
  if (role === 'petugas') return <OfficerDashboard />;
  return <EmployeeDashboard />;
}
