import type { CookieOptions, RequestHandler } from 'express';

import { env } from '../../config/env';
import type { LoginInput, RegisterInput } from './auth.schemas';
import { AuthService } from './auth.service';
import { SESSION_COOKIE_NAME } from './auth.middleware';

const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
};

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register: RequestHandler = async (request, response) => {
    const session = await this.authService.register(request.body as RegisterInput);
    setSessionCookie(response, session.sessionToken, session.expiresAt);

    response.status(201).json({
      user: session.user,
      csrfToken: session.csrfToken,
    });
  };

  login: RequestHandler = async (request, response) => {
    const session = await this.authService.login(request.body as LoginInput);
    setSessionCookie(response, session.sessionToken, session.expiresAt);

    response.status(200).json({
      user: session.user,
      csrfToken: session.csrfToken,
    });
  };

  session: RequestHandler = async (request, response) => {
    const authentication = await this.authService.authenticate(
      request.cookies[SESSION_COOKIE_NAME],
    );

    if (!authentication) {
      response.status(200).json({ user: null, csrfToken: null });
      return;
    }

    response.status(200).json({
      user: authentication.user,
      csrfToken: authentication.csrfToken,
    });
  };

  me: RequestHandler = (request, response) => {
    response.status(200).json({ user: request.auth!.user });
  };

  logout: RequestHandler = async (request, response) => {
    await this.authService.logout(request.auth!.sessionId);
    response.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions);
    response.status(204).send();
  };
}

function setSessionCookie(response: Parameters<RequestHandler>[1], token: string, expiresAt: Date) {
  response.cookie(SESSION_COOKIE_NAME, token, {
    ...sessionCookieOptions,
    expires: expiresAt,
  });
}
