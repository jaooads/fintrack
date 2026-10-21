import type { RequestHandler } from 'express';

import type { CreateCategoryInput, UpdateCategoryInput } from './category.schemas';
import { CategoryService } from './category.service';

export class CategoryController {
  constructor(private readonly categoryService: CategoryService) {}

  list: RequestHandler = async (request, response) => {
    const categories = await this.categoryService.list(request.auth!.user.id);
    response.status(200).json({ categories });
  };

  create: RequestHandler = async (request, response) => {
    const category = await this.categoryService.create(
      request.auth!.user.id,
      request.body as CreateCategoryInput,
    );
    response.status(201).json({ category });
  };

  update: RequestHandler = async (request, response) => {
    const category = await this.categoryService.update(
      request.auth!.user.id,
      response.locals.validatedParams.id as string,
      request.body as UpdateCategoryInput,
    );
    response.status(200).json({ category });
  };

  delete: RequestHandler = async (request, response) => {
    await this.categoryService.delete(
      request.auth!.user.id,
      response.locals.validatedParams.id as string,
    );
    response.status(204).send();
  };
}
