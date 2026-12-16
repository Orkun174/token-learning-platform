// Prisma CLI settings (ADR-03). DATABASE_URL comes from docker-compose.yml;
// commands that do not connect (validate, generate) work without it.
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
