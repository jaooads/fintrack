import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { useAuth } from './useAuth';

export function ProtectedRoute() {
  const { session, isLoading, error, retry } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullPageStatus message="Verificando sua sessão…" />;
  }

  if (error && !session) {
    return (
      <main className="grid min-h-screen place-content-center gap-4 bg-stone-50 px-6 text-center text-slate-700">
        <p role="alert">Não foi possível carregar sua conta. {error.message}</p>
        <button className="font-semibold text-teal-700" onClick={retry} type="button">
          Tentar novamente
        </button>
      </main>
    );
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

export function FullPageStatus({ message }: { message: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-stone-50 px-6 text-slate-700">
      <p className="animate-pulse text-sm font-medium">{message}</p>
    </main>
  );
}
