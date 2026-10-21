import { createApp } from './app';
import { env } from './config/env';
import { appDataSource } from './database/data-source';

async function startServer() {
  await appDataSource.initialize();
  await appDataSource.runMigrations();

  const app = createApp(appDataSource);
  const server = app.listen(env.PORT, () => {
    console.log(`FinTrack API disponível em http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} recebido. Encerrando a aplicação...`);

    server.close(() => {
      void appDataSource.destroy().finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error: unknown) => {
  console.error('Não foi possível iniciar a API.', error);
  process.exit(1);
});
