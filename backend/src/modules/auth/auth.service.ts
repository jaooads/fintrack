import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { LessThanOrEqual, QueryFailedError, type DataSource, type EntityManager } from 'typeorm';

import { env } from '../../config/env';
import { AppError } from '../../shared/errors/app-error';
import { createDefaultCategories } from '../categories/category.defaults';
import type { LoginInput, RegisterInput } from './auth.schemas';
import { toPublicUser, type AuthenticatedSession, type NewSession } from './auth.types';
import { AuthAccount } from './entities/auth-account.entity';
import { Session } from './entities/session.entity';
import { User } from './entities/user.entity';
import { hashPassword, verifyPassword } from './password.service';

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1_000;

export class AuthService {
  constructor(private readonly dataSource: DataSource) {}

  async register(input: RegisterInput): Promise<NewSession> {
    const email = normalizeEmail(input.email);
    const userRepository = this.dataSource.getRepository(User);

    if (await userRepository.existsBy({ email })) {
      throw new AppError(
        409,
        'ACCOUNT_CREATION_FAILED',
        'Não foi possível criar uma conta com os dados informados.',
      );
    }

    const passwordHash = await hashPassword(input.password);
    const sessionToken = generateSecretToken();

    try {
      const { user, session } = await this.dataSource.transaction(async (manager) => {
        const user = manager.create(User, {
          name: input.name.trim(),
          email,
          emailVerifiedAt: null,
        });
        await manager.save(user);

        const account = manager.create(AuthAccount, {
          userId: user.id,
          provider: 'credential',
          providerAccountId: email,
          passwordHash,
        });
        await manager.save(account);

        await createDefaultCategories(manager, user.id);

        const session = await this.persistSession(manager, user.id, sessionToken);
        return { user, session };
      });

      return this.toNewSession(user, session, sessionToken);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        throw new AppError(
          409,
          'ACCOUNT_CREATION_FAILED',
          'Não foi possível criar uma conta com os dados informados.',
        );
      }

      throw error;
    }
  }

  async login(input: LoginInput): Promise<NewSession> {
    const email = normalizeEmail(input.email);
    const account = await this.dataSource
      .getRepository(AuthAccount)
      .createQueryBuilder('account')
      .addSelect('account.passwordHash')
      .innerJoinAndSelect('account.user', 'user')
      .where('account.provider = :provider', { provider: 'credential' })
      .andWhere('account.providerAccountId = :email COLLATE NOCASE', { email })
      .getOne();

    const passwordMatches = account?.passwordHash
      ? await verifyPassword(account.passwordHash, input.password)
      : await performDummyPasswordCheck(input.password);

    if (!account || !passwordMatches) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
    }

    const sessionToken = generateSecretToken();
    const session = await this.persistSession(
      this.dataSource.manager,
      account.userId,
      sessionToken,
    );
    return this.toNewSession(account.user, session, sessionToken);
  }

  async authenticate(sessionToken: string | undefined): Promise<AuthenticatedSession | null> {
    if (!sessionToken) {
      return null;
    }

    const tokenHash = hashToken(sessionToken);
    const session = await this.dataSource
      .getRepository(Session)
      .createQueryBuilder('session')
      .addSelect('session.tokenHash')
      .innerJoinAndSelect('session.user', 'user')
      .where('session.tokenHash = :tokenHash', { tokenHash })
      .getOne();

    if (!session) {
      return null;
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      await this.dataSource.getRepository(Session).delete({ id: session.id });
      return null;
    }

    return {
      sessionId: session.id,
      sessionToken,
      csrfToken: deriveCsrfToken(sessionToken),
      user: toPublicUser(session.user),
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.dataSource.getRepository(Session).delete({ id: sessionId });
  }

  async deleteExpiredSessions(): Promise<void> {
    await this.dataSource.getRepository(Session).delete({ expiresAt: LessThanOrEqual(new Date()) });
  }

  isValidCsrfToken(sessionToken: string, csrfToken: string): boolean {
    const expectedToken = deriveCsrfToken(sessionToken);
    const provided = Buffer.from(csrfToken);
    const expected = Buffer.from(expectedToken);

    return provided.length === expected.length && timingSafeEqual(expected, provided);
  }

  private async persistSession(
    manager: EntityManager,
    userId: string,
    sessionToken: string,
  ): Promise<Session> {
    const now = new Date();
    const session = manager.create(Session, {
      userId,
      tokenHash: hashToken(sessionToken),
      expiresAt: new Date(now.getTime() + SESSION_DURATION_MS),
      lastSeenAt: now,
    });

    return manager.save(session);
  }

  private toNewSession(user: User, session: Session, sessionToken: string): NewSession {
    return {
      sessionId: session.id,
      sessionToken,
      csrfToken: deriveCsrfToken(sessionToken),
      expiresAt: session.expiresAt,
      user: toPublicUser(user),
    };
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function generateSecretToken(): string {
  return randomBytes(32).toString('base64url');
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function deriveCsrfToken(sessionToken: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(sessionToken).digest('base64url');
}

async function performDummyPasswordCheck(password: string): Promise<false> {
  await hashPassword(password);
  return false;
}
