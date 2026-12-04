import { TableColumn, type MigrationInterface, type QueryRunner } from 'typeorm';

export class InstallmentPaymentMethod1792274000000 implements MigrationInterface {
  name = 'InstallmentPaymentMethod1792274000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'installment_purchases',
      new TableColumn({
        name: 'payment_method',
        type: 'varchar',
        length: '16',
        isNullable: false,
        default: "'DIRECT'",
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('installment_purchases', 'payment_method');
  }
}
