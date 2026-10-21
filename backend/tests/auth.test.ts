import type { Express } from 'express';
import request, { type Agent } from 'supertest';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';
import { AuthAccount } from '../src/modules/auth/entities/auth-account.entity';

describe('autenticação tradicional', () => {
  let app: Express;
  let dataSource: DataSource;
  let userA: Agent;
  let userB: Agent;
  let userACsrfToken: string;
  let userAId: string;
  let userBId: string;

  beforeAll(async () => {
    dataSource = createDataSource(':memory:');
    await dataSource.initialize();
    await dataSource.runMigrations();
    app = createApp(dataSource);
    userA = request.agent(app);
    userB = request.agent(app);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('cadastra usuários e mantém a senha apenas como hash Argon2id', async () => {
    const response = await userA.post('/api/auth/register').send({
      name: 'Ana Souza',
      email: 'ANA@EXAMPLE.COM',
      password: 'senha-segura-123',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      name: 'Ana Souza',
      email: 'ana@example.com',
    });
    expect(response.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(response.headers['set-cookie']?.[0]).toContain('SameSite=Lax');
    expect(response.body).not.toHaveProperty('password');

    userAId = response.body.user.id as string;
    userACsrfToken = response.body.csrfToken as string;

    const account = await dataSource
      .getRepository(AuthAccount)
      .createQueryBuilder('account')
      .addSelect('account.passwordHash')
      .where('account.providerAccountId = :email', { email: 'ana@example.com' })
      .getOneOrFail();

    expect(account.passwordHash).toMatch(/^\$argon2id\$/);
    expect(account.passwordHash).not.toContain('senha-segura-123');
  });

  it('não aceita cadastro duplicado', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Outra Ana',
      email: 'ana@example.com',
      password: 'outra-senha-segura',
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('ACCOUNT_CREATION_FAILED');
  });

  it('não revela se o e-mail existe quando o login falha', async () => {
    const wrongPassword = await request(app).post('/api/auth/login').send({
      email: 'ana@example.com',
      password: 'senha-incorreta',
    });
    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'desconhecido@example.com',
      password: 'senha-incorreta',
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('autentica credenciais válidas e mantém a sessão entre requisições', async () => {
    const loginAgent = request.agent(app);
    const login = await loginAgent.post('/api/auth/login').send({
      email: 'ANA@EXAMPLE.COM',
      password: 'senha-segura-123',
    });

    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(userAId);
    expect(login.body.csrfToken).toEqual(expect.any(String));

    const session = await loginAgent.get('/api/auth/session');
    expect(session.status).toBe(200);
    expect(session.body.user.id).toBe(userAId);
  });

  it('protege a rota privada e ignora userId fornecido pelo cliente', async () => {
    const registration = await userB.post('/api/auth/register').send({
      name: 'Bruno Lima',
      email: 'bruno@example.com',
      password: 'senha-segura-456',
    });
    userBId = registration.body.user.id as string;

    const anonymousResponse = await request(app).get('/api/me');
    const userAResponse = await userA.get(`/api/me?userId=${userBId}`).set('x-user-id', userBId);

    expect(anonymousResponse.status).toBe(401);
    expect(userAResponse.status).toBe(200);
    expect(userAResponse.body.user.id).toBe(userAId);
    expect(userAResponse.body.user.id).not.toBe(userBId);
  });

  it('exige CSRF no logout e invalida a sessão no banco', async () => {
    const missingCsrf = await userA.post('/api/auth/logout');
    expect(missingCsrf.status).toBe(403);

    const logout = await userA.post('/api/auth/logout').set('x-csrf-token', userACsrfToken);
    expect(logout.status).toBe(204);

    const afterLogout = await userA.get('/api/me');
    expect(afterLogout.status).toBe(401);
  });
});
