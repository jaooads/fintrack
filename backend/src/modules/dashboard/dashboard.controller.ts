import type { RequestHandler } from 'express';

import { DashboardService } from './dashboard.service';

export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  show: RequestHandler = async (request, response) => {
    const query = response.locals.validatedQuery as { month?: string };
    const summary = await this.dashboardService.getMonthlySummary(
      request.auth!.user.id,
      query.month,
    );
    response.status(200).json(summary);
  };
}
