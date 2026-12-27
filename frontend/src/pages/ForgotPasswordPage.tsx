import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';

import { requestPasswordReset } from '../features/auth/auth.service';
import { AuthShell } from '../features/auth/AuthShell';
import { ApiError } from '../lib/api';
import { ErrorMessage, FormField, SuccessMessage } from './LoginPage';

const forgotSchema = z.object({ email: z.email('Informe um e-mail válido.') });

type ForgotForm = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setServerError(null);

    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Não foi possível enviar.');
    }
  });

  return (
    <AuthShell
      title="Redefinir senha"
      description="Informe seu e-mail para receber o link de redefinição."
      footer={
        <Link className="font-semibold text-teal-700 hover:text-teal-800" to="/login">
          Voltar para o login
        </Link>
      }
    >
      {sent ? (
        <SuccessMessage message="Se houver uma conta com este e-mail, você receberá um link em instantes. Confira também o spam." />
      ) : (
        <form className="space-y-5" onSubmit={onSubmit} noValidate>
          <FormField
            label="E-mail"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />

          {serverError && <ErrorMessage message={serverError} />}

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Enviando…' : 'Enviar link'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
