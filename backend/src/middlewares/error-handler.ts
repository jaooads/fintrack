import type { ErrorRequestHandler, RequestHandler } from 'express';

import { env } from '../config/env';
import { AppError } from '../shared/errors/app-error';

export const notFoundHandler: RequestHandler = (_request, response) => {
  response.status(404).json({
    code: 'ROUTE_NOT_FOUND',
    message: 'Rota não encontrada.',
  });
};

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      code: error.code,
      message: error.message,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
    });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error(error);
  }

  response.status(500).json({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Ocorreu um erro interno.',
  });
};
