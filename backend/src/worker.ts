import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

const HEARTBEAT_MS = 60_000;

/**
 * Background worker, built from the same image as the API and started with
 * `node dist/worker.js` (deployment.md). Scheduled jobs are registered in
 * WorkerModule; the 24-hour lesson completion (US-12) runs in the API until
 * bookings move to PostgreSQL, see LessonCompletionScheduler.
 */
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  const logger = new Logger('Worker');
  logger.log('Worker started');
  // Keeps the process alive until the first scheduled job is registered.
  setInterval(() => logger.debug('heartbeat'), HEARTBEAT_MS);
}
void bootstrap();
