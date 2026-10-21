import type { DataSource } from 'typeorm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';

describe('GET /api/health', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = createDataSource(':memory:');
    await dataSource.initialize();
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('confirma que a API e o SQLite estão disponíveis', async () => {
    const response = await request(createApp(dataSource)).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      database: 'connected',
    });
    expect(response.body.timestamp).toEqual(expect.any(String));
  });
});
