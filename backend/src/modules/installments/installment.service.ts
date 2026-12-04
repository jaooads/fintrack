import { In, IsNull, type DataSource, type EntityManager } from 'typeorm';

import { AppError } from '../../shared/errors/app-error';
import { financialToday } from '../../shared/finance/financial-date';
import { Category } from '../categories/entities/category.entity';
import { FinancialTransaction } from '../transactions/entities/financial-transaction.entity';
import { InstallmentPurchase } from './entities/installment-purchase.entity';
import { Installment } from './entities/installment.entity';
import { generateInstallments, summarizePurchase } from './installment.rules';
import {
  createPurchaseSchema,
  type CreatePurchaseInput,
  type UpdatePurchaseInput,
} from './installment.schemas';

// SQLite usa uma conexão por DataSource. Enfileirar estas operações impede
// transações sobrepostas e dois cliques gerando pagamentos duplicados.
const pendingWrites = new WeakMap<DataSource, Promise<unknown>>();

export class InstallmentService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string) {
    const purchases = await this.dataSource.getRepository(InstallmentPurchase).find({
      where: { userId },
      relations: { category: true, installments: true },
      order: { createdAt: 'DESC' },
    });
    const today = financialToday();
    return purchases.map((purchase) => summarizePurchase(purchase, today));
  }

  async get(userId: string, id: string) {
    return summarizePurchase(await this.findPurchase(this.dataSource.manager, userId, id));
  }

  async create(userId: string, input: CreatePurchaseInput) {
    const id = await this.write(async (manager) => {
      await this.assertExpenseCategory(manager, userId, input.categoryId);
      const { paidInstallments, ...purchaseInput } = input;
      const purchase = manager.create(InstallmentPurchase, { ...purchaseInput, userId });
      await manager.save(purchase);
      await this.saveSchedule(manager, purchase, paidInstallments);
      return purchase.id;
    });
    return this.get(userId, id);
  }

  async update(userId: string, id: string, input: UpdatePurchaseInput) {
    await this.write(async (manager) => {
      const purchase = await this.findPurchase(manager, userId, id);
      const hasPayments = purchase.installments.some((installment) => installment.paidAt);
      const paymentMethodOnly = Object.keys(input).every((key) => key === 'paymentMethod');
      if (hasPayments && !paymentMethodOnly) this.assertNoPayments(purchase);
      if (
        hasPayments &&
        purchase.paymentMethod === 'CREDIT_CARD' &&
        input.paymentMethod === 'DIRECT'
      ) {
        throw new AppError(
          409,
          'PAYMENT_METHOD_REQUIRES_REOPEN',
          'Reabra as parcelas pagas antes de mudar para pagamento por fora da fatura.',
        );
      }
      const parsed = createPurchaseSchema.safeParse({
        description: input.description ?? purchase.description,
        categoryId: input.categoryId ?? purchase.categoryId,
        totalAmount: input.totalAmount ?? purchase.totalAmount,
        installmentCount: input.installmentCount ?? purchase.installmentCount,
        firstDueDate: input.firstDueDate ?? purchase.firstDueDate,
        paymentMethod: input.paymentMethod ?? purchase.paymentMethod,
        paidInstallments: 0,
      });
      if (!parsed.success) {
        throw new AppError(422, 'INVALID_PURCHASE', parsed.error.issues[0].message);
      }
      const purchaseData = {
        description: parsed.data.description,
        categoryId: parsed.data.categoryId,
        totalAmount: parsed.data.totalAmount,
        installmentCount: parsed.data.installmentCount,
        firstDueDate: parsed.data.firstDueDate,
        paymentMethod: parsed.data.paymentMethod,
      };
      await this.assertExpenseCategory(manager, userId, purchaseData.categoryId);
      const scheduleChanged =
        purchaseData.totalAmount !== purchase.totalAmount ||
        purchaseData.installmentCount !== purchase.installmentCount ||
        purchaseData.firstDueDate !== purchase.firstDueDate;
      if (purchase.paymentMethod === 'DIRECT' && purchaseData.paymentMethod === 'CREDIT_CARD') {
        const installmentIds = purchase.installments.map((installment) => installment.id);
        if (installmentIds.length > 0) {
          await manager.delete(FinancialTransaction, {
            userId,
            installmentId: In(installmentIds),
          });
        }
      }
      // Atualiza somente campos persistidos; relations carregadas não são salvas.
      await manager.update(InstallmentPurchase, { id, userId }, purchaseData);
      if (scheduleChanged) {
        await manager.delete(Installment, { purchaseId: id });
        await this.saveSchedule(manager, Object.assign(purchase, purchaseData));
      }
    });
    return this.get(userId, id);
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.write(async (manager) => {
      const purchase = await this.findPurchase(manager, userId, id);
      this.assertNoPayments(purchase);
      await manager.delete(InstallmentPurchase, { id, userId });
    });
  }

  async pay(userId: string, id: string) {
    const purchaseId = await this.write(async (manager) => {
      const installment = await this.findInstallment(manager, userId, id);
      // Repetir a mesma operação é seguro e não cria outra despesa.
      if (installment.paidAt) return installment.purchaseId;
      const now = new Date();
      if (installment.purchase.paymentMethod === 'DIRECT') {
        await this.assertExpenseCategory(manager, userId, installment.purchase.categoryId);
        await manager.save(
          manager.create(FinancialTransaction, {
            userId,
            categoryId: installment.purchase.categoryId,
            installmentId: id,
            description: `${installment.purchase.description} (${installment.number}/${installment.purchase.installmentCount})`,
            type: 'EXPENSE',
            amount: installment.amount,
            date: financialToday(now),
          }),
        );
      }
      await manager.update(Installment, { id, paidAt: IsNull() }, { paidAt: now });
      return installment.purchaseId;
    });
    return this.get(userId, purchaseId);
  }

  async reopen(userId: string, id: string) {
    const purchaseId = await this.write(async (manager) => {
      const installment = await this.findInstallment(manager, userId, id);
      if (!installment.paidAt) return installment.purchaseId;
      await manager.delete(FinancialTransaction, { userId, installmentId: id });
      await manager.update(Installment, { id }, { paidAt: null });
      return installment.purchaseId;
    });
    return this.get(userId, purchaseId);
  }

  private async findPurchase(manager: EntityManager, userId: string, id: string) {
    const purchase = await manager.findOne(InstallmentPurchase, {
      where: { id, userId },
      relations: { category: true, installments: true },
    });
    if (!purchase) throw new AppError(404, 'PURCHASE_NOT_FOUND', 'Parcelamento não encontrado.');
    return purchase;
  }

  private async findInstallment(manager: EntityManager, userId: string, id: string) {
    const installment = await manager
      .getRepository(Installment)
      .createQueryBuilder('installment')
      .innerJoinAndSelect('installment.purchase', 'purchase')
      .where('installment.id = :id AND purchase.userId = :userId', { id, userId })
      .getOne();
    if (!installment) throw new AppError(404, 'INSTALLMENT_NOT_FOUND', 'Parcela não encontrada.');
    return installment;
  }

  private assertNoPayments(purchase: InstallmentPurchase) {
    if (purchase.installments.some((installment) => installment.paidAt)) {
      throw new AppError(
        409,
        'PURCHASE_HAS_PAYMENTS',
        'Reabra as parcelas pagas antes de editar ou excluir este parcelamento.',
      );
    }
  }

  private async assertExpenseCategory(manager: EntityManager, userId: string, categoryId: string) {
    const category = await manager.findOneBy(Category, { id: categoryId, userId });
    if (!category) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Categoria não encontrada.');
    if (category.type !== 'EXPENSE')
      throw new AppError(422, 'CATEGORY_TYPE_MISMATCH', 'Selecione uma categoria de despesa.');
  }

  private async saveSchedule(
    manager: EntityManager,
    purchase: InstallmentPurchase,
    paidInstallments = 0,
  ) {
    const historicalPaymentDate = paidInstallments > 0 ? new Date() : null;
    const installments = generateInstallments(
      purchase.totalAmount,
      purchase.installmentCount,
      purchase.firstDueDate,
    ).map((item) =>
      manager.create(Installment, {
        ...item,
        purchaseId: purchase.id,
        paidAt: item.number <= paidInstallments ? historicalPaymentDate : null,
      }),
    );
    await manager.save(installments);
  }

  private write<T>(operation: (manager: EntityManager) => Promise<T>): Promise<T> {
    const previous = pendingWrites.get(this.dataSource) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => this.dataSource.transaction(operation));
    pendingWrites.set(this.dataSource, next);
    return next;
  }
}
