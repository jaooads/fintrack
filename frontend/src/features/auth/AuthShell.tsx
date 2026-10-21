import type { PropsWithChildren, ReactNode } from 'react';

type AuthShellProps = PropsWithChildren<{
  title: string;
  description: string;
  footer: ReactNode;
}>;

export function AuthShell({ title, description, footer, children }: AuthShellProps) {
  return (
    <main className="min-h-screen bg-stone-50 px-5 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_24px_80px_-42px_rgba(15,23,42,0.4)] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden bg-teal-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <Brand light />
          <div>
            <p className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
              Clareza hoje. Tranquilidade para planejar amanhã.
            </p>
            <p className="mt-5 max-w-md leading-7 text-teal-100">
              Acompanhe gastos, compromissos e o momento em que suas contas começarão a aliviar.
            </p>
          </div>
          <p className="text-sm text-teal-200">Gestão financeira pessoal, sem complicação.</p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md">
            <div className="mb-10 lg:hidden">
              <Brand />
            </div>
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-3 leading-7 text-slate-600">{description}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-8 text-center text-sm text-slate-600">{footer}</div>
          </div>
        </section>
      </div>
    </main>
  );
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className="inline-flex items-center gap-3">
      <span
        className={`grid size-10 place-items-center rounded-2xl text-lg font-bold shadow-sm ${
          light ? 'bg-white text-teal-800' : 'bg-teal-700 text-white'
        }`}
      >
        F
      </span>
      <span className="text-xl font-semibold tracking-tight">FinTrack</span>
    </div>
  );
}
