import type { RequestHandler } from 'express';

import { RecurringService } from './recurring.service';
import type {
  CreateRecurringInput,
  UpdateRecurringInput,
  OccurrenceQuery,
} from './recurring.schemas';

export class RecurringController {
  constructor(private readonly service: RecurringService) {}

  list: RequestHandler = async (request, response) => {
    response.json({ recurringTransactions: await this.service.list(request.auth!.user.id) });
  };
  get: RequestHandler = async (request, response) => {
    response.json({
      recurringTransaction: await this.service.get(
        request.auth!.user.id,
        response.locals.validatedParams.id as string,
      ),
    });
  };
  create: RequestHandler = async (request, response) => {
    response.status(201).json({
      recurringTransaction: await this.service.create(
        request.auth!.user.id,
        request.body as CreateRecurringInput,
      ),
    });
  };
  update: RequestHandler = async (request, response) => {
    response.json({
      recurringTransaction: await this.service.update(
        request.auth!.user.id,
        response.locals.validatedParams.id as string,
        request.body as UpdateRecurringInput,
      ),
    });
  };
  delete: RequestHandler = async (request, response) => {
    await this.service.delete(request.auth!.user.id, response.locals.validatedParams.id as string);
    response.status(204).send();
  };
  occurrences: RequestHandler = async (request, response) => {
    response.json(
      await this.service.occurrences(
        request.auth!.user.id,
        response.locals.validatedQuery as OccurrenceQuery,
      ),
    );
  };
}
