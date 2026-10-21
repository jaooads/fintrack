import type { RequestHandler } from 'express';

import { InstallmentService } from './installment.service';
import type { CreatePurchaseInput, UpdatePurchaseInput } from './installment.schemas';

export class InstallmentController {
  constructor(private readonly service: InstallmentService) {}

  list: RequestHandler = async (request, response) => {
    response.json({ purchases: await this.service.list(request.auth!.user.id) });
  };
  get: RequestHandler = async (request, response) => {
    response.json({
      purchase: await this.service.get(
        request.auth!.user.id,
        response.locals.validatedParams.id as string,
      ),
    });
  };
  create: RequestHandler = async (request, response) => {
    const purchase = await this.service.create(
      request.auth!.user.id,
      request.body as CreatePurchaseInput,
    );
    response.status(201).json({ purchase });
  };
  update: RequestHandler = async (request, response) => {
    const purchase = await this.service.update(
      request.auth!.user.id,
      response.locals.validatedParams.id as string,
      request.body as UpdatePurchaseInput,
    );
    response.json({ purchase });
  };
  delete: RequestHandler = async (request, response) => {
    await this.service.delete(request.auth!.user.id, response.locals.validatedParams.id as string);
    response.status(204).send();
  };
  pay: RequestHandler = async (request, response) => {
    response.json({
      purchase: await this.service.pay(
        request.auth!.user.id,
        response.locals.validatedParams.id as string,
      ),
    });
  };
  reopen: RequestHandler = async (request, response) => {
    response.json({
      purchase: await this.service.reopen(
        request.auth!.user.id,
        response.locals.validatedParams.id as string,
      ),
    });
  };
}
