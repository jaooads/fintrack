import 'reflect-metadata';

import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { DataSource } from 'typeorm';

import { env } from '../config/env';
import { AuthAccount } from '../modules/auth/entities/auth-account.entity';
import { Session } from '../modules/auth/entities/session.entity';
import { User } from '../modules/auth/entities/user.entity';
import { Category } from '../modules/categories/entities/category.entity';
import { FinancialTransaction } from '../modules/transactions/entities/financial-transaction.entity';
import { InstallmentPurchase } from '../modules/installments/entities/installment-purchase.entity';
import { Installment } from '../modules/installments/entities/installment.entity';
import { RecurringTransaction } from '../modules/recurring/entities/recurring-transaction.entity';
import { InitialAuth1792270000000 } from './migrations/1792270000000-initial-auth';
import { CategoriesAndTransactions1792271000000 } from './migrations/1792271000000-categories-and-transactions';
import { Installments1792272000000 } from './migrations/1792272000000-installments';
import { RecurringTransactions1792273000000 } from './migrations/1792273000000-recurring-transactions';
import { InstallmentPaymentMethod1792274000000 } from './migrations/1792274000000-installment-payment-method';

export function createDataSource(databasePath: string) {
  if (databasePath !== ':memory:') {
    mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  return new DataSource({
    type: 'better-sqlite3',
    database: databasePath,
    synchronize: false,
    migrationsRun: false,
    enableWAL: databasePath !== ':memory:',
    timeout: 5_000,
    entities: [
      User,
      AuthAccount,
      Session,
      Category,
      FinancialTransaction,
      InstallmentPurchase,
      Installment,
      RecurringTransaction,
    ],
    migrations: [
      InitialAuth1792270000000,
      CategoriesAndTransactions1792271000000,
      Installments1792272000000,
      RecurringTransactions1792273000000,
      InstallmentPaymentMethod1792274000000,
    ],
    prepareDatabase(database) {
      database.pragma('foreign_keys = ON');
    },
  });
}

const resolvedDatabasePath =
  env.DATABASE_PATH === ':memory:' ? ':memory:' : path.resolve(process.cwd(), env.DATABASE_PATH);

export const appDataSource = createDataSource(resolvedDatabasePath);
