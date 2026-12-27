import { z } from 'zod';

// O Supabase Auth usa bcrypt, que aceita no máximo 72 bytes (acentos ocupam mais de um).
export const newPasswordSchema = z
  .string()
  .min(10, 'Use pelo menos 10 caracteres.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use uma senha mais curta.');
