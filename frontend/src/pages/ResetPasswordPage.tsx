import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { updatePassword } from '../features/auth/auth.service';
import { AuthShell } from '../features/auth/AuthShell';
import { newPasswordSchema } from '../features/auth/password.schema';
import { FullPageStatus } from '../features/auth/ProtectedRoute';
import { useAuth } from '../features/auth/useAuth';
import { ApiError } from '../lib/api';
import { ErrorMessage, FormField } from './LoginPage';

const resetSchema = z
  .object({ password: newPasswordSchema, passwordConfirmation: z.string() })
  .refine((values) => values.password === values.passwordConfirmation, {
    path: ['passwordConfirmation'],
    message: 'As senhas não coincidem.',
  });

type ResetForm = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { session, isLoading } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({ resolver: zodResolver(resetSchema) });

  const onSubmit = handleSubmit(async ({ password }) => {
    setServerError(null);

    try {
      await updatePassword(password);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'Não foi possível redefinir a senha.',
      );
    }
  });

  if (isLoading) {
    return <FullPageStatus message="Validando o link…" />;
  }

  return (
    <AuthShell
      title="Crie uma nova senha"
      description={
        session
          ? `Defina a nova senha de ${session.user.email}.`
          : 'Este link é inválido ou já expirou.'
      }
      footer={
        <Link
          className="font-semibold text-teal-700 hover:text-teal-800"
          to={session ? '/dashboard' : '/forgot-password'}
        >
          {session ? 'Agora não' : 'Pedir um novo link'}
        </Link>
      }
    >
      {session && (
        <form className="space-y-5" onSubmit={onSubmit} noValidate>
          <FormField
            label="Nova senha"
            type="password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <FormField
            label="Confirme a nova senha"
            type="password"
            autoComplete="new-password"
            error={errors.passwordConfirmation?.message}
            {...register('passwordConfirmation')}
          />

          {serverError && <ErrorMessage message={serverError} />}

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Salvando…' : 'Salvar nova senha'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
