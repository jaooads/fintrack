import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { DataSource } from 'typeorm';

import { AuthController } from './modules/auth/auth.controller';
import { enforceTrustedOrigin, requireAuth, requireCsrf } from './modules/auth/auth.middleware';
import { loginSchema, registerSchema } from './modules/auth/auth.schemas';
import { AuthService } from './modules/auth/auth.service';
import { CategoryController } from './modules/categories/category.controller';
import {
  categoryParamsSchema,
  createCategorySchema,
  updateCategorySchema,
} from './modules/categories/category.schemas';
import { CategoryService } from './modules/categories/category.service';
import { DashboardController } from './modules/dashboard/dashboard.controller';
import { DashboardService } from './modules/dashboard/dashboard.service';
import { HealthController } from './modules/health/health.controller';
import { InstallmentController } from './modules/installments/installment.controller';
import { InstallmentService } from './modules/installments/installment.service';
import {
  createPurchaseSchema,
  updatePurchaseSchema,
  installmentParamsSchema,
  emptyMutationSchema,
} from './modules/installments/installment.schemas';
import { TransactionController } from './modules/transactions/transaction.controller';
import {
  createTransactionSchema,
  dashboardQuerySchema,
  transactionListQuerySchema,
  transactionParamsSchema,
  updateTransactionSchema,
} from './modules/transactions/transaction.schemas';
import { TransactionService } from './modules/transactions/transaction.service';
import { RecurringController } from './modules/recurring/recurring.controller';
import { RecurringService } from './modules/recurring/recurring.service';
import {
  createRecurringSchema,
  updateRecurringSchema,
  recurringParamsSchema,
  occurrenceQuerySchema,
} from './modules/recurring/recurring.schemas';
import { ProjectionController } from './modules/projection/projection.controller';
import { projectionQuerySchema } from './modules/projection/projection.schemas';
import { ProjectionService } from './modules/projection/projection.service';
import { validateBody, validateParams, validateQuery } from './shared/http/validate';

export function createRoutes(dataSource: DataSource) {
  const routes = Router();
  const authService = new AuthService(dataSource);
  const authController = new AuthController(authService);
  const categoryService = new CategoryService(dataSource);
  const categoryController = new CategoryController(categoryService);
  const transactionService = new TransactionService(dataSource);
  const transactionController = new TransactionController(transactionService);
  const recurringService = new RecurringService(dataSource);
  const dashboardController = new DashboardController(
    new DashboardService(dataSource, transactionService, recurringService),
  );
  const healthController = new HealthController(dataSource);
  const installmentController = new InstallmentController(new InstallmentService(dataSource));
  const recurringController = new RecurringController(recurringService);
  const projectionController = new ProjectionController(
    new ProjectionService(dataSource, recurringService),
  );

  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1_000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
    },
  });

  routes.get('/health', healthController.show);

  routes.post(
    '/auth/register',
    authRateLimit,
    enforceTrustedOrigin,
    validateBody(registerSchema),
    authController.register,
  );
  routes.post(
    '/auth/login',
    authRateLimit,
    enforceTrustedOrigin,
    validateBody(loginSchema),
    authController.login,
  );
  routes.get('/auth/session', authController.session);
  routes.use(requireAuth(authService));
  routes.post(
    '/auth/logout',
    enforceTrustedOrigin,
    requireCsrf(authService),
    authController.logout,
  );

  routes.get('/me', authController.me);

  routes.get('/categories', categoryController.list);
  routes.post(
    '/categories',
    enforceTrustedOrigin,
    requireCsrf(authService),
    validateBody(createCategorySchema),
    categoryController.create,
  );
  routes.patch(
    '/categories/:id',
    enforceTrustedOrigin,
    requireCsrf(authService),
    validateParams(categoryParamsSchema),
    validateBody(updateCategorySchema),
    categoryController.update,
  );
  routes.delete(
    '/categories/:id',
    enforceTrustedOrigin,
    requireCsrf(authService),
    validateParams(categoryParamsSchema),
    categoryController.delete,
  );

  routes.get(
    '/transactions',
    validateQuery(transactionListQuerySchema),
    transactionController.list,
  );
  routes.post(
    '/transactions',
    enforceTrustedOrigin,
    requireCsrf(authService),
    validateBody(createTransactionSchema),
    transactionController.create,
  );
  routes.get(
    '/transactions/:id',
    validateParams(transactionParamsSchema),
    transactionController.get,
  );
  routes.patch(
    '/transactions/:id',
    enforceTrustedOrigin,
    requireCsrf(authService),
    validateParams(transactionParamsSchema),
    validateBody(updateTransactionSchema),
    transactionController.update,
  );
  routes.delete(
    '/transactions/:id',
    enforceTrustedOrigin,
    requireCsrf(authService),
    validateParams(transactionParamsSchema),
    transactionController.delete,
  );

  routes.get('/dashboard', validateQuery(dashboardQuerySchema), dashboardController.show);
  routes.get('/projection', validateQuery(projectionQuerySchema), projectionController.show);

  const installmentMutation = [enforceTrustedOrigin, requireCsrf(authService)];
  routes.get('/installment-purchases', installmentController.list);
  routes.post(
    '/installment-purchases',
    ...installmentMutation,
    validateBody(createPurchaseSchema),
    installmentController.create,
  );
  routes.get(
    '/installment-purchases/:id',
    validateParams(installmentParamsSchema),
    installmentController.get,
  );
  routes.patch(
    '/installment-purchases/:id',
    ...installmentMutation,
    validateParams(installmentParamsSchema),
    validateBody(updatePurchaseSchema),
    installmentController.update,
  );
  routes.delete(
    '/installment-purchases/:id',
    ...installmentMutation,
    validateParams(installmentParamsSchema),
    installmentController.delete,
  );
  routes.patch(
    '/installments/:id/pay',
    ...installmentMutation,
    validateParams(installmentParamsSchema),
    validateBody(emptyMutationSchema),
    installmentController.pay,
  );
  routes.patch(
    '/installments/:id/reopen',
    ...installmentMutation,
    validateParams(installmentParamsSchema),
    validateBody(emptyMutationSchema),
    installmentController.reopen,
  );

  const recurringMutation = [enforceTrustedOrigin, requireCsrf(authService)];
  routes.get('/recurring-transactions', recurringController.list);
  routes.post(
    '/recurring-transactions',
    ...recurringMutation,
    validateBody(createRecurringSchema),
    recurringController.create,
  );
  routes.get(
    '/recurring-transactions/occurrences',
    validateQuery(occurrenceQuerySchema),
    recurringController.occurrences,
  );
  routes.get(
    '/recurring-transactions/:id',
    validateParams(recurringParamsSchema),
    recurringController.get,
  );
  routes.patch(
    '/recurring-transactions/:id',
    ...recurringMutation,
    validateParams(recurringParamsSchema),
    validateBody(updateRecurringSchema),
    recurringController.update,
  );
  routes.delete(
    '/recurring-transactions/:id',
    ...recurringMutation,
    validateParams(recurringParamsSchema),
    recurringController.delete,
  );

  return routes;
}
