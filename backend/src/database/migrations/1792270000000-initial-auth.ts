import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialAuth1792270000000 implements MigrationInterface {
  name = 'InitialAuth1792270000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" ("id" varchar(36) PRIMARY KEY NOT NULL, "name" varchar(80) NOT NULL, "email" varchar(254) COLLATE NOCASE NOT NULL, "email_verified_at" datetime, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "uq_users_email" UNIQUE ("email"))`,
    );

    await queryRunner.query(
      `CREATE TABLE "auth_accounts" ("id" varchar(36) PRIMARY KEY NOT NULL, "user_id" varchar(36) NOT NULL, "provider" varchar(32) NOT NULL, "provider_account_id" varchar(254) NOT NULL, "password_hash" text, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "uq_auth_accounts_provider_account" UNIQUE ("provider", "provider_account_id"), CONSTRAINT "fk_auth_accounts_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      'CREATE INDEX "idx_auth_accounts_user_id" ON "auth_accounts" ("user_id")',
    );

    await queryRunner.query(
      `CREATE TABLE "sessions" ("id" varchar(36) PRIMARY KEY NOT NULL, "user_id" varchar(36) NOT NULL, "token_hash" varchar(64) NOT NULL, "expires_at" datetime NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "last_seen_at" datetime NOT NULL, CONSTRAINT "fk_sessions_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query('CREATE INDEX "idx_sessions_user_id" ON "sessions" ("user_id")');
    await queryRunner.query('CREATE INDEX "idx_sessions_expires_at" ON "sessions" ("expires_at")');
    await queryRunner.query(
      'CREATE UNIQUE INDEX "uq_sessions_token_hash" ON "sessions" ("token_hash")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "uq_sessions_token_hash"');
    await queryRunner.query('DROP INDEX "idx_sessions_expires_at"');
    await queryRunner.query('DROP INDEX "idx_sessions_user_id"');
    await queryRunner.query('DROP TABLE "sessions"');
    await queryRunner.query('DROP INDEX "idx_auth_accounts_user_id"');
    await queryRunner.query('DROP TABLE "auth_accounts"');
    await queryRunner.query('DROP TABLE "users"');
  }
}
