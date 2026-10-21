import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

import { AppError } from '../errors/app-error';

export function validateBody(schema: ZodType): RequestHandler {
  return (request, _response, next) => {
    const result = schema.safeParse(request.body);

    if (!result.success) {
      const fieldErrors: Record<string, string[]> = {};

      for (const issue of result.error.issues) {
        const field = issue.path.join('.') || 'root';
        fieldErrors[field] ??= [];
        fieldErrors[field].push(issue.message);
      }

      next(new AppError(422, 'VALIDATION_ERROR', 'Verifique os dados informados.', fieldErrors));
      return;
    }

    request.body = result.data;
    next();
  };
}

export function validateParams(schema: ZodType): RequestHandler {
  return validateRequestPart(schema, 'params');
}

export function validateQuery(schema: ZodType): RequestHandler {
  return validateRequestPart(schema, 'query');
}

function validateRequestPart(schema: ZodType, part: 'params' | 'query'): RequestHandler {
  return (request, response, next) => {
    const result = schema.safeParse(request[part]);

    if (!result.success) {
      const fieldErrors: Record<string, string[]> = {};

      for (const issue of result.error.issues) {
        const field = issue.path.join('.') || 'root';
        fieldErrors[field] ??= [];
        fieldErrors[field].push(issue.message);
      }

      next(new AppError(422, 'VALIDATION_ERROR', 'Verifique os dados informados.', fieldErrors));
      return;
    }

    response.locals[part === 'params' ? 'validatedParams' : 'validatedQuery'] = result.data;
    next();
  };
}
