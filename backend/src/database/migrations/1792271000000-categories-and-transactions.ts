import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CategoriesAndTransactions1792271000000 implements MigrationInterface {
  name = 'CategoriesAndTransactions1792271000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "categories" ("id" varchar(36) PRIMARY KEY NOT NULL, "user_id" varchar(36) NOT NULL, "name" varchar(60) COLLATE NOCASE NOT NULL, "type" varchar(16) NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "ck_categories_type" CHECK ("type" IN ('INCOME', 'EXPENSE')), CONSTRAINT "uq_categories_user_name_type" UNIQUE ("user_id", "name", "type"), CONSTRAINT "fk_categories_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query('CREATE INDEX "idx_categories_user_id" ON "categories" ("user_id")');
    await queryRunner.query(
      'CREATE INDEX "idx_categories_user_type" ON "categories" ("user_id", "type")',
    );

    await queryRunner.query(
      `CREATE TABLE "transactions" ("id" varchar(36) PRIMARY KEY NOT NULL, "user_id" varchar(36) NOT NULL, "category_id" varchar(36) NOT NULL, "description" varchar(120) NOT NULL, "type" varchar(16) NOT NULL, "amount" integer NOT NULL, "date" date NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "ck_transactions_type" CHECK ("type" IN ('INCOME', 'EXPENSE')), CONSTRAINT "ck_transactions_amount_positive" CHECK ("amount" > 0), CONSTRAINT "fk_transactions_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "fk_transactions_category" FOREIGN KEY ("category_id") REFERENCES "categories" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      'CREATE INDEX "idx_transactions_category_id" ON "transactions" ("category_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_transactions_user_date" ON "transactions" ("user_id", "date")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_transactions_user_type_date" ON "transactions" ("user_id", "type", "date")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_transactions_user_type_date"');
    await queryRunner.query('DROP INDEX "idx_transactions_user_date"');
    await queryRunner.query('DROP INDEX "idx_transactions_category_id"');
    await queryRunner.query('DROP TABLE "transactions"');
    await queryRunner.query('DROP INDEX "idx_categories_user_type"');
    await queryRunner.query('DROP INDEX "idx_categories_user_id"');
    await queryRunner.query('DROP TABLE "categories"');
  }
}
