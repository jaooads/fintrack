import { Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from './components/layout/AppLayout';
import { GuestRoute, ProtectedRoute } from './features/auth/ProtectedRoute';
import { CategoriesPage } from './pages/CategoriesPage';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { TransactionFormPage } from './pages/TransactionFormPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { InstallmentsPage } from './pages/InstallmentsPage';
import { InstallmentDetailPage } from './pages/InstallmentDetailPage';
import { InstallmentFormPage } from './pages/InstallmentFormPage';
import { RecurringPage } from './pages/RecurringPage';
import { RecurringFormPage } from './pages/RecurringFormPage';

export function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Fora das rotas de visitante: o link do e-mail já abre uma sessão temporária. */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/transactions/new" element={<TransactionFormPage />} />
          <Route path="/transactions/:id/edit" element={<TransactionFormPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/installments" element={<InstallmentsPage />} />
          <Route path="/installments/new" element={<InstallmentFormPage />} />
          <Route path="/installments/:id" element={<InstallmentDetailPage />} />
          <Route path="/installments/:id/edit" element={<InstallmentFormPage />} />
          <Route path="/planning" element={<RecurringPage />} />
          <Route path="/planning/new" element={<RecurringFormPage />} />
          <Route path="/planning/:id/edit" element={<RecurringFormPage />} />
          <Route path="/recurring" element={<Navigate to="/planning" replace />} />
          <Route path="/recurring/new" element={<RecurringFormPage />} />
          <Route path="/recurring/:id/edit" element={<RecurringFormPage />} />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
