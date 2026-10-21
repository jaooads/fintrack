import type { RequestHandler } from 'express';
import type { DataSource } from 'typeorm';

export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  show: RequestHandler = async (_request, response) => {
    await this.dataSource.query('SELECT 1');

    response.status(200).json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  };
}
