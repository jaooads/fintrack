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
import { Category, type CategoryType } from '../../categories/entities/category.entity';

@Entity({ name: 'recurring_transactions' })
@Check('ck_recurring_type', `"type" IN ('INCOME', 'EXPENSE')`)
@Check('ck_recurring_amount', '"amount" > 0')
@Check('ck_recurring_day', '"day_of_month" BETWEEN 1 AND 31')
@Check('ck_recurring_dates', '"end_date" IS NULL OR "end_date" >= "start_date"')
@Check('ck_recurring_active', '"active" IN (0, 1)')
@Check('ck_recurring_projection', '"include_in_projection" IN (0, 1)')
@Index('idx_recurring_user_active', ['userId', 'active'])
export class RecurringTransaction {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @Index('idx_recurring_category')
  @Column({ name: 'category_id', type: 'varchar', length: 36 })
  categoryId!: string;

  @Column({ type: 'varchar', length: 120 })
  description!: string;

  @Column({ type: 'varchar', length: 16 })
  type!: CategoryType;

  @Column({ type: 'integer' })
  amount!: number;

  @Column({ name: 'day_of_month', type: 'integer' })
  dayOfMonth!: number;

  @Column({ type: 'boolean', default: true })
  active!: boolean;

  @Column({ name: 'include_in_projection', type: 'boolean', default: true })
  includeInProjection!: boolean;

  @Column({ name: 'start_date', type: 'date' })
  startDate!: string;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_recurring_user' })
  user!: User;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id', foreignKeyConstraintName: 'fk_recurring_category' })
  category!: Category;
}
