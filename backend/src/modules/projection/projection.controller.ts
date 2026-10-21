import type { RequestHandler } from 'express';

import type { ProjectionQuery } from './projection.schemas';
import { ProjectionService } from './projection.service';

export class ProjectionController {
  constructor(private readonly projectionService: ProjectionService) {}

  show: RequestHandler = async (request, response) => {
    const query = response.locals.validatedQuery as ProjectionQuery;
    const projection = await this.projectionService.calculate(request.auth!.user.id, query);
    response.status(200).json(projection);
  };
}
