import type { FactoryProvider, InjectionToken } from '@nestjs/common';
import { persistenceMode } from './persistence';
import { PrismaService } from './prisma.service';

/**
 * Provides `token` with the PostgreSQL repository when `DATABASE_URL` is set
 * and with the in-memory repository otherwise.
 */
export function repositoryProvider<T>(
  token: InjectionToken,
  inMemory: () => T,
  postgres: (prisma: PrismaService) => T,
): FactoryProvider<T> {
  return {
    provide: token,
    useFactory: (prisma: PrismaService | null) =>
      persistenceMode() === 'postgres' && prisma
        ? postgres(prisma)
        : inMemory(),
    inject: [PrismaService],
  };
}
