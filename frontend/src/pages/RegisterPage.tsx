import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';

import { AuthShell } from '../features/auth/AuthShell';
import { newPasswordSchema } from '../features/auth/password.schema';
import { useAuth } from '../features/auth/useAuth';
import { ApiError } from '../lib/api';
import { ErrorMessage, FormField, SuccessMessage } from './LoginPage';

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe seu nome.').max(80),
    email: z.email('Informe um e-mail válido.'),
    password: newPasswordSchema,
    passwordConfirmation: z.string(),
  })
  .refine((values) => values.password === values.passwordConfirmation, {
    path: ['passwordConfirmation'],
    message: 'As senhas não coincidem.',
  });

type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const { register: createAccount } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async ({ passwordConfirmation: _, ...input }) => {
    setServerError(null);

    try {
      const session = await createAccount(input);
      if (session) navigate('/dashboard', { replace: true });
      else setEmailSent(true);
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'Não foi possível criar sua conta.',
      );
    }
  });

  return (
    <AuthShell
      title="Crie sua conta"
      description="Comece com uma base segura para organizar suas finanças."
      footer={
        <>
          Já possui uma conta?{' '}
          <Link className="font-semibold text-teal-700 hover:text-teal-800" to="/login">
            Entrar
          </Link>
        </>
      }
    >
      {emailSent ? (
        <SuccessMessage message="Enviamos um link de confirmação para o seu e-mail. Se ele já tiver uma conta neste ambiente, entre com a senha atual ou use “Esqueci minha senha”." />
      ) : (
        <form className="space-y-5" onSubmit={onSubmit} noValidate>
          <FormField
            label="Nome"
            autoComplete="name"
            error={errors.name?.message}
            {...register('name')}
          />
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
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <FormField
            label="Confirme a senha"
            type="password"
            autoComplete="new-password"
            error={errors.passwordConfirmation?.message}
            {...register('passwordConfirmation')}
          />

          {serverError && <ErrorMessage message={serverError} />}

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Criando conta…' : 'Criar conta'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
