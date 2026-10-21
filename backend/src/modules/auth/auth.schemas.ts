import { z } from 'zod';

const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.'));

const passwordSchema = z
  .string()
  .min(10, 'A senha deve possuir pelo menos 10 caracteres.')
  .max(128, 'A senha deve possuir no máximo 128 caracteres.');

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Informe seu nome.')
    .max(80, 'O nome deve possuir no máximo 80 caracteres.'),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Informe sua senha.').max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
