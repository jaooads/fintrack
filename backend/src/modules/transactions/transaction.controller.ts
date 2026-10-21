import type { RequestHandler } from 'express';

import type {
  CreateTransactionInput,
  TransactionListQuery,
  UpdateTransactionInput,
} from './transaction.schemas';
import { TransactionService } from './transaction.service';

export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  list: RequestHandler = async (request, response) => {
    const transactions = await this.transactionService.list(
      request.auth!.user.id,
      response.locals.validatedQuery as TransactionListQuery,
    );
    response.status(200).json({ transactions });
  };

  get: RequestHandler = async (request, response) => {
    const transaction = await this.transactionService.get(
      request.auth!.user.id,
      response.locals.validatedParams.id as string,
    );
    response.status(200).json({ transaction });
  };

  create: RequestHandler = async (request, response) => {
    const transaction = await this.transactionService.create(
      request.auth!.user.id,
      request.body as CreateTransactionInput,
    );
    response.status(201).json({ transaction });
  };

  update: RequestHandler = async (request, response) => {
    const transaction = await this.transactionService.update(
      request.auth!.user.id,
      response.locals.validatedParams.id as string,
      request.body as UpdateTransactionInput,
    );
    response.status(200).json({ transaction });
  };

  delete: RequestHandler = async (request, response) => {
    await this.transactionService.delete(
      request.auth!.user.id,
      response.locals.validatedParams.id as string,
    );
    response.status(204).send();
  };
}
