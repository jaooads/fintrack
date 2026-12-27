import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { AuthShell } from '../features/auth/AuthShell';
import { useAuth } from '../features/auth/useAuth';
import { ApiError } from '../lib/api';

const loginSchema = z.object({
  email: z.email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (input) => {
    setServerError(null);

    try {
      await login(input);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Não foi possível entrar.');
    }
  });

  return (
    <AuthShell
      title="Entre na sua conta"
      description="Acesse seu panorama financeiro e continue de onde parou."
      footer={
        <>
          Ainda não possui uma conta?{' '}
          <Link className="font-semibold text-teal-700 hover:text-teal-800" to="/register">
            Criar conta
          </Link>
        </>
      }
    >
      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        <FormField
          label="E-mail"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          label="Senha"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="text-right text-sm">
          <Link className="font-semibold text-teal-700 hover:text-teal-800" to="/forgot-password">
            Esqueci minha senha
          </Link>
        </div>

        {serverError && <ErrorMessage message={serverError} />}

        <button className="primary-button" disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </AuthShell>
  );
}

type FormFieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
};

export function FormField({ label, error, id, ...props }: FormFieldProps) {
  const fieldId = id ?? props.name;

  return (
    <label className="block" htmlFor={fieldId}>
      <span className="mb-2 block text-sm font-medium text-slate-700">{label}</span>
      <input
        {...props}
        id={fieldId}
        aria-invalid={Boolean(error)}
        className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-teal-600 focus:ring-4 focus:ring-teal-600/10"
      />
      {error && <span className="mt-2 block text-sm text-red-600">{error}</span>}
    </label>
  );
}

export function ErrorMessage({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </p>
  );
}

export function SuccessMessage({ message }: { message: string }) {
  return (
    <p
      className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800"
      role="status"
    >
      {message}
    </p>
  );
}
