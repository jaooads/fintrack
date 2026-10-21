import {
  TableColumn,
  TableForeignKey,
  TableIndex,
  type MigrationInterface,
  type QueryRunner,
} from 'typeorm';

export class Installments1792272000000 implements MigrationInterface {
  name = 'Installments1792272000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "installment_purchases" ("id" varchar(36) PRIMARY KEY NOT NULL, "user_id" varchar(36) NOT NULL, "category_id" varchar(36) NOT NULL, "description" varchar(100) NOT NULL, "total_amount" integer NOT NULL, "installment_count" integer NOT NULL, "first_due_date" date NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "ck_purchases_total" CHECK ("total_amount" > 0 AND "total_amount" >= "installment_count"), CONSTRAINT "ck_purchases_count" CHECK ("installment_count" BETWEEN 1 AND 360), CONSTRAINT "fk_purchases_user" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "fk_purchases_category" FOREIGN KEY ("category_id") REFERENCES "categories" ("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      'CREATE INDEX "idx_purchases_user" ON "installment_purchases" ("user_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_purchases_category" ON "installment_purchases" ("category_id")',
    );
    await queryRunner.query(
      `CREATE TABLE "installments" ("id" varchar(36) PRIMARY KEY NOT NULL, "purchase_id" varchar(36) NOT NULL, "number" integer NOT NULL, "amount" integer NOT NULL, "due_date" date NOT NULL, "paid_at" datetime, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "uq_installments_purchase_number" UNIQUE ("purchase_id", "number"), CONSTRAINT "ck_installments_amount" CHECK ("amount" > 0), CONSTRAINT "ck_installments_number" CHECK ("number" BETWEEN 1 AND 360), CONSTRAINT "fk_installments_purchase" FOREIGN KEY ("purchase_id") REFERENCES "installment_purchases" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
    );
    await queryRunner.query(
      'CREATE INDEX "idx_installments_purchase" ON "installments" ("purchase_id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_installments_due_date" ON "installments" ("due_date")',
    );
    await queryRunner.addColumn(
      'transactions',
      new TableColumn({ name: 'installment_id', type: 'varchar', length: '36', isNullable: true }),
    );
    await queryRunner.createIndex(
      'transactions',
      new TableIndex({
        name: 'uq_transactions_installment',
        columnNames: ['installment_id'],
        isUnique: true,
      }),
    );
    await queryRunner.createForeignKey(
      'transactions',
      new TableForeignKey({
        name: 'fk_transactions_installment',
        columnNames: ['installment_id'],
        referencedTableName: 'installments',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'NO ACTION',
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Pagamentos continuam como despesas normais caso a funcionalidade seja revertida.
    await queryRunner.dropForeignKey('transactions', 'fk_transactions_installment');
    await queryRunner.dropIndex('transactions', 'uq_transactions_installment');
    await queryRunner.dropColumn('transactions', 'installment_id');
    await queryRunner.query('DROP TABLE "installments"');
    await queryRunner.query('DROP TABLE "installment_purchases"');
  }
}
