import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from './useAuth';

export function ProtectedRoute() {
  const { session, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageStatus message="Verificando sua sessão…" />;
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

export function GuestRoute() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return <FullPageStatus message="Carregando…" />;
  }

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function FullPageStatus({ message }: { message: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-stone-50 px-6 text-slate-700">
      <p className="animate-pulse text-sm font-medium">{message}</p>
    </main>
  );
}
