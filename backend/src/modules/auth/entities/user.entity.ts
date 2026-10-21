import { randomUUID } from 'node:crypto';

import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

import { AuthAccount } from './auth-account.entity';
import { Session } from './session.entity';
import { Category } from '../../categories/entities/category.entity';
import { FinancialTransaction } from '../../transactions/entities/financial-transaction.entity';

@Entity({ name: 'users' })
@Unique('uq_users_email', ['email'])
export class User {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 254, collation: 'NOCASE' })
  email!: string;

  @Column({ name: 'email_verified_at', type: 'datetime', nullable: true })
  emailVerifiedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @OneToMany(() => AuthAccount, (account) => account.user)
  accounts!: AuthAccount[];

  @OneToMany(() => Session, (session) => session.user)
  sessions!: Session[];

  @OneToMany(() => Category, (category) => category.user)
  categories!: Category[];

  @OneToMany(() => FinancialTransaction, (transaction) => transaction.user)
  transactions!: FinancialTransaction[];
}
