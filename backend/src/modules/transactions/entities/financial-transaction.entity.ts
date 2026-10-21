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
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../../auth/entities/user.entity';
import { Category } from '../../categories/entities/category.entity';
import { Installment } from '../../installments/entities/installment.entity';

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

@Entity({ name: 'transactions' })
@Check('ck_transactions_type', `"type" IN ('INCOME', 'EXPENSE')`)
@Check('ck_transactions_amount_positive', '"amount" > 0')
@Index('idx_transactions_user_date', ['userId', 'date'])
@Index('idx_transactions_user_type_date', ['userId', 'type', 'date'])
export class FinancialTransaction {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @Index('idx_transactions_category_id')
  @Column({ name: 'category_id', type: 'varchar', length: 36 })
  categoryId!: string;

  @Index('uq_transactions_installment', { unique: true })
  @Column({ name: 'installment_id', type: 'varchar', length: 36, nullable: true })
  installmentId!: string | null;

  @Column({ type: 'varchar', length: 120 })
  description!: string;

  @Column({ type: 'varchar', length: 16 })
  type!: TransactionType;

  @Column({ type: 'integer' })
  amount!: number;

  @Column({ type: 'date' })
  date!: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @ManyToOne(() => User, (user) => user.transactions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_transactions_user' })
  user!: User;

  @ManyToOne(() => Category, (category) => category.transactions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id', foreignKeyConstraintName: 'fk_transactions_category' })
  category!: Category;

  @ManyToOne(() => Installment, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'installment_id', foreignKeyConstraintName: 'fk_transactions_installment' })
  installment!: Installment | null;
}
