import type { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';

/**
 * With `DATABASE_URL` set the e2e tests run against PostgreSQL; this empties
 * every table before a test so tests do not see each other's data. Without
 * it the data is in memory and a new app starts empty, so this does nothing.
 */
export async function resetDatabase(app: INestApplication): Promise<void> {
  const prisma = app.get(PrismaService, { strict: false });
  if (!prisma) {
    return;
  }
  const tables = await prisma.root.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.root.$executeRawUnsafe(`TRUNCATE ${list} CASCADE`);
}

/**
 * Admin tokens in the tests are signed directly, so with PostgreSQL the
 * administrator also needs a users row (disputes and audit logs refer to it).
 */
export async function createAdminUser(
  app: INestApplication,
  userId: string,
): Promise<void> {
  const prisma = app.get(PrismaService, { strict: false });
  if (!prisma) {
    return;
  }
  await prisma.root.user.create({
    data: {
      id: userId,
      role: 'ADMIN',
      provider: 'github',
      providerSubject: `admin-${userId}`,
    },
  });
}
