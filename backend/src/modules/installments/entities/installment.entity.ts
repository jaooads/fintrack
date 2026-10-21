import { randomUUID } from 'node:crypto';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

import { InstallmentPurchase } from './installment-purchase.entity';

@Entity({ name: 'installments' })
@Unique('uq_installments_purchase_number', ['purchaseId', 'number'])
@Check('ck_installments_amount', '"amount" > 0')
@Check('ck_installments_number', '"number" BETWEEN 1 AND 360')
@Index('idx_installments_due_date', ['dueDate'])
export class Installment {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Index('idx_installments_purchase')
  @Column({ name: 'purchase_id', type: 'varchar', length: 36 })
  purchaseId!: string;

  @Column({ type: 'integer' })
  number!: number;

  @Column({ type: 'integer' })
  amount!: number;

  @Column({ name: 'due_date', type: 'date' })
  dueDate!: string;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @ManyToOne(() => InstallmentPurchase, (purchase) => purchase.installments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'purchase_id', foreignKeyConstraintName: 'fk_installments_purchase' })
  purchase!: InstallmentPurchase;
}
