import 'dotenv/config';

import { z } from 'zod';

const developmentSessionSecret = 'development-only-session-secret-change-me';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().max(65_535).default(3000),
    DATABASE_PATH: z.string().min(1).default('./data/fintrack.sqlite'),
    FRONTEND_URL: z.url().default('http://localhost:5173'),
    SESSION_SECRET: z.string().min(32).default(developmentSessionSecret),
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === 'production' && value.SESSION_SECRET === developmentSessionSecret) {
      context.addIssue({
        code: 'custom',
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET deve ser configurado em produção.',
      });
    }
  });

export const env = envSchema.parse(process.env);
