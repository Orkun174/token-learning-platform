import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

const HEARTBEAT_MS = 60_000;

/**
 * Background worker, built from the same image as the API and started with
 * `node dist/worker.js` (deployment.md). Scheduled jobs are registered in
 * WorkerModule; the 24-hour lesson completion (US-12) runs here when data is
 * stored in PostgreSQL, see lessonCompletionSkipReason.
 */
async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  const logger = new Logger('Worker');
  logger.log('Worker started');
  // The job timers are unref'd, so this keeps the process alive.
  setInterval(() => logger.debug('heartbeat'), HEARTBEAT_MS);
}
void bootstrap();
