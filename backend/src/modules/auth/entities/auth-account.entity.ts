import { randomUUID } from 'node:crypto';

import {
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

import { User } from './user.entity';

export const AUTH_PROVIDERS = ['credential', 'google'] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

@Entity({ name: 'auth_accounts' })
@Unique('uq_auth_accounts_provider_account', ['provider', 'providerAccountId'])
export class AuthAccount {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string = randomUUID();

  @Index('idx_auth_accounts_user_id')
  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId!: string;

  @Column({ type: 'varchar', length: 32 })
  provider!: AuthProvider;

  @Column({ name: 'provider_account_id', type: 'varchar', length: 254 })
  providerAccountId!: string;

  @Column({ name: 'password_hash', type: 'text', nullable: true, select: false })
  passwordHash!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime' })
  updatedAt!: Date;

  @ManyToOne(() => User, (user) => user.accounts, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'fk_auth_accounts_user',
  })
  user!: User;
}
