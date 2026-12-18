import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/hooks/useAuth';
import { LoanCartProvider } from '@/hooks/useLoanCart';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { VerifyReceiptPage } from '@/pages/shared/VerifyReceiptPage';
import { DashboardPage } from '@/pages/shared/DashboardPage';
import { ProfilePage } from '@/pages/shared/ProfilePage';
import { DocumentSearchPage } from '@/pages/documents/DocumentSearchPage';
import { DocumentManagementPage } from '@/pages/documents/DocumentManagementPage';
import { LoanCartPage } from '@/pages/loans/LoanCartPage';
import { LoanRequestsListPage } from '@/pages/loans/LoanRequestsListPage';
import { LoanTransactionsPage } from '@/pages/loans/LoanTransactionsPage';
import { DocumentReturnsPage } from '@/pages/loans/DocumentReturnsPage';
import { ReportsPage } from '@/pages/admin/ReportsPage';
import { UserManagementPage } from '@/pages/admin/UserManagementPage';
import { WilayahManagementPage } from '@/pages/admin/WilayahManagementPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/verify-receipt/:token" element={<VerifyReceiptPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<LoanCartProvider><AppLayout /></LoanCartProvider>}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/loans/requests" element={<LoanRequestsListPage />} />
                <Route path="/loans/transactions" element={<LoanTransactionsPage />} />

                {/* Pegawai only */}
                <Route element={<ProtectedRoute allowedRoles={['pegawai']} />}>
                  <Route path="/loans/request" element={<DocumentSearchPage availableOnly />} />
                </Route>

                {/* Pegawai & Admin */}
                <Route element={<ProtectedRoute allowedRoles={['pegawai', 'admin']} />}>
                  <Route path="/loans/cart" element={<LoanCartPage />} />
                </Route>

                {/* Petugas only */}
                <Route element={<ProtectedRoute allowedRoles={['petugas']} />}>
                  <Route path="/documents" element={<DocumentManagementPage />} />
                </Route>

                {/* Staff only: Admin & Petugas */}
                <Route element={<ProtectedRoute allowedRoles={['admin', 'petugas']} />}>
                  <Route path="/documents/search" element={<DocumentSearchPage />} />
                  <Route path="/loans/returns" element={<DocumentReturnsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                </Route>

                {/* Admin only */}
                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route path="/admin/users" element={<UserManagementPage />} />
                  <Route path="/admin/wilayah" element={<WilayahManagementPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
