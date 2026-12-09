import { INestApplication } from '@nestjs/common';
import { ProblemExceptionFilter } from './common/problem.exception';

/** Every route is served under /api, matching the `servers` entry in openapi.yaml. */
export const API_PREFIX = 'api';

export function configureApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalFilters(new ProblemExceptionFilter());
  app.enableShutdownHooks();
  return app;
}
