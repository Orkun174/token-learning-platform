/**
 * Chooses where the API keeps its data (ADR-03).
 *
 * With `DATABASE_URL` set, as in docker-compose.yml, every store uses
 * PostgreSQL through Prisma. Without it the API keeps its data in memory,
 * which is what the unit tests and `npm run start:dev` without a database use;
 * that data is lost when the process stops.
 */
export type PersistenceMode = 'postgres' | 'memory';

export function persistenceMode(
  env: NodeJS.ProcessEnv = process.env,
): PersistenceMode {
  return env.DATABASE_URL?.trim() ? 'postgres' : 'memory';
}
