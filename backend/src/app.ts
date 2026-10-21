import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import type { DataSource } from 'typeorm';

import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/error-handler';
import { createRoutes } from './route';

export function createApp(dataSource: DataSource) {
  const app = express();

  app.disable('x-powered-by');
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }
  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createRoutes(dataSource));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
