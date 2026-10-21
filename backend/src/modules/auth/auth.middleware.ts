import type { RequestHandler } from 'express';

import { env } from '../../config/env';
import { AppError } from '../../shared/errors/app-error';
import type { AuthService } from './auth.service';

export const SESSION_COOKIE_NAME =
  env.NODE_ENV === 'production' ? '__Host-fintrack_session' : 'fintrack_session';

export function requireAuth(authService: AuthService): RequestHandler {
  return async (request, _response, next) => {
    try {
      const authentication = await authService.authenticate(request.cookies[SESSION_COOKIE_NAME]);

      if (!authentication) {
        next(new AppError(401, 'AUTHENTICATION_REQUIRED', 'Autenticação necessária.'));
        return;
      }

      request.auth = authentication;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireCsrf(authService: AuthService): RequestHandler {
  return (request, _response, next) => {
    const csrfToken = request.get('x-csrf-token');

    if (
      !request.auth ||
      !csrfToken ||
      !authService.isValidCsrfToken(request.auth.sessionToken, csrfToken)
    ) {
      next(new AppError(403, 'INVALID_CSRF_TOKEN', 'A solicitação não pôde ser validada.'));
      return;
    }

    next();
  };
}

export const enforceTrustedOrigin: RequestHandler = (request, _response, next) => {
  const origin = request.get('origin');
  const fetchSite = request.get('sec-fetch-site');

  if ((origin && origin !== env.FRONTEND_URL) || fetchSite === 'cross-site') {
    next(new AppError(403, 'UNTRUSTED_ORIGIN', 'Origem da solicitação não permitida.'));
    return;
  }

  next();
};
