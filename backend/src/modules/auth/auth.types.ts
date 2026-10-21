import type { User } from './entities/user.entity';

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
};

export type AuthenticatedSession = {
  sessionId: string;
  sessionToken: string;
  csrfToken: string;
  user: PublicUser;
};

export type NewSession = AuthenticatedSession & {
  expiresAt: Date;
};

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}
