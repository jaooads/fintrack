import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import { useAuth } from '../../features/auth/useAuth';

const navigation = [
  { to: '/dashboard', label: 'Visão geral', shortLabel: 'Início' },
  { to: '/transactions', label: 'Lançamentos', shortLabel: 'Extrato' },
  { to: '/installments', label: 'Parcelamentos', shortLabel: 'Parcelas' },
  { to: '/planning', label: 'Planejamento', shortLabel: 'Planejar' },
  { to: '/categories', label: 'Categorias', shortLabel: 'Categorias' },
];

export function AppLayout() {
  const navigate = useNavigate();
  const { session, logout } = useAuth();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white p-6 lg:block">
        <Brand />
        <nav className="mt-10 space-y-2" aria-label="Navegação principal">
          {navigation.map((item) => (
            <NavItem key={item.to} to={item.to} label={item.label} />
          ))}
        </nav>
        <div className="absolute inset-x-6 bottom-6 border-t border-slate-200 pt-5">
          <p className="truncate text-sm font-medium">{session?.user.name}</p>
          <p className="truncate text-xs text-slate-500">{session?.user.email}</p>
          <button
            className="mt-4 text-sm font-medium text-slate-600 hover:text-slate-900"
            onClick={() => void handleLogout()}
            type="button"
          >
            Sair da conta
          </button>
        </div>
      </aside>

      <div className="pb-24 lg:ml-64 lg:pb-0">
        <header className="border-b border-slate-200 bg-white px-5 py-4 lg:hidden">
          <div className="flex items-center justify-between">
            <Brand />
            <button
              className="text-sm font-medium text-slate-600"
              onClick={() => void handleLogout()}
              type="button"
            >
              Sair
            </button>
          </div>
        </header>
        <Outlet />
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Navegação principal"
      >
        {navigation.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `min-w-0 px-1 py-4 text-center text-[11px] font-semibold ${isActive ? 'text-teal-700' : 'text-slate-500'}`
            }
          >
            {item.shortLabel}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <div className="inline-flex items-center gap-3">
      <span className="grid size-9 place-items-center rounded-xl bg-teal-700 font-bold text-white">
        F
      </span>
      <span className="text-lg font-semibold tracking-tight">FinTrack</span>
    </div>
  );
}

function NavItem({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `block rounded-xl px-4 py-3 text-sm font-medium transition ${
          isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-600 hover:bg-slate-50'
        }`
      }
    >
      {label}
    </NavLink>
  );
}
