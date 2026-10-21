import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RecurringTransactions1792273000000 implements MigrationInterface {
  name = 'RecurringTransactions1792273000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "recurring_transactions" ("id" varchar(36) PRIMARY KEY NOT NULL, "user_id" varchar(36) NOT NULL, "category_id" varchar(36) NOT NULL, "description" varchar(120) NOT NULL, "type" varchar(16) NOT NULL, "amount" integer NOT NULL, "day_of_month" integer NOT NULL, "active" boolean NOT NULL DEFAULT (1), "include_in_projection" boolean NOT NULL DEFAULT (1), "start_date" date NOT NULL, "end_date" date, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "ck_recurring_type" CHECK ("type" IN ('INCOME', 'EXPENSE')), CONSTRAINT "ck_recurring_amount" CHECK ("amount" > 0), CONSTRAINT "ck_recurring_day" CHECK ("day_of_month" BETWEEN 1 AND 31), CONSTRAINT "ck_recurring_dates" CHECK ("end_date" IS NULL OR "end_date" >= "start_date"), CONSTRAINT "ck_recurring_active" CHECK ("active" IN (0, 1)), CONSTRAINT "ck_recurring_projection" CHECK ("include_in_projection" IN (0, 1)), CONSTRAINT "fk_recurring_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "fk_recurring_category" FOREIGN KEY ("category_id") REFERENCES "categories" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      'CREATE INDEX "idx_recurring_user_active" ON "recurring_transactions" ("user_id", "active")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_recurring_category" ON "recurring_transactions" ("category_id")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_recurring_category"');
    await queryRunner.query('DROP INDEX "idx_recurring_user_active"');
    await queryRunner.query('DROP TABLE "recurring_transactions"');
  }
}
