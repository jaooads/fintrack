import { randomUUID } from 'node:crypto';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../../auth/entities/user.entity';
import { Category } from '../../categories/entities/category.entity';
import { Installment } from './installment.entity';

export const INSTALLMENT_PAYMENT_METHODS = ['DIRECT', 'CREDIT_CARD'] as const;
export type InstallmentPaymentMethod = (typeof INSTALLMENT_PAYMENT_METHODS)[number];

@Entity({ name: 'installment_purchases' })
@Check('ck_purchases_total', '"total_amount" > 0 AND "total_amount" >= "installment_count"')
@Check('ck_purchases_count', '"installment_count" BETWEEN 1 AND 360')
export class InstallmentPurchase {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Index('idx_purchases_user')
  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @Index('idx_purchases_category')
  @Column({ name: 'category_id', type: 'varchar', length: 36 })
  categoryId!: string;

  @Column({ type: 'varchar', length: 100 })
  description!: string;

  @Column({ name: 'total_amount', type: 'integer' })
  totalAmount!: number;

  @Column({ name: 'installment_count', type: 'integer' })
  installmentCount!: number;

  @Column({ name: 'first_due_date', type: 'date' })
  firstDueDate!: string;

  @Column({ name: 'payment_method', type: 'varchar', length: 16, default: 'DIRECT' })
  paymentMethod!: InstallmentPaymentMethod;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_purchases_user' })
  user!: User;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id', foreignKeyConstraintName: 'fk_purchases_category' })
  category!: Category;

  @OneToMany(() => Installment, (installment) => installment.purchase)
  installments!: Installment[];
}
