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
  Unique,
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../../auth/entities/user.entity';
import { FinancialTransaction } from '../../transactions/entities/financial-transaction.entity';

export const CATEGORY_TYPES = ['INCOME', 'EXPENSE'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

@Entity({ name: 'categories' })
@Check('ck_categories_type', `"type" IN ('INCOME', 'EXPENSE')`)
@Unique('uq_categories_user_name_type', ['userId', 'name', 'type'])
@Index('idx_categories_user_type', ['userId', 'type'])
export class Category {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Index('idx_categories_user_id')
  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @Column({ type: 'varchar', length: 60, collation: 'NOCASE' })
  name!: string;

  @Column({ type: 'varchar', length: 16 })
  type!: CategoryType;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @ManyToOne(() => User, (user) => user.categories, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_categories_user' })
  user!: User;

  @OneToMany(() => FinancialTransaction, (transaction) => transaction.category)
  transactions!: FinancialTransaction[];
}
