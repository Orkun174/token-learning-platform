import { Global, Logger, Module } from '@nestjs/common';
import { persistenceMode } from './persistence';
import { PrismaService } from './prisma.service';
import {
  InMemoryUnitOfWork,
  PrismaUnitOfWork,
  UNIT_OF_WORK,
} from './unit-of-work';

/**
 * Global database module (ADR-03). Provides the Prisma client when
 * `DATABASE_URL` is set and the unit of work every service uses for its
 * transactions. Feature modules pick their PostgreSQL or in-memory
 * repository with `persistenceMode()`.
 */
@Global()
@Module({
  providers: [
    {
      provide: PrismaService,
      useFactory: (): PrismaService | null => {
        const logger = new Logger('DatabaseModule');
        if (persistenceMode() === 'postgres') {
          logger.log('Storing data in PostgreSQL');
          return new PrismaService();
        }
        logger.warn(
          'DATABASE_URL is not set: data is kept in memory and lost on restart',
        );
        return null;
      },
    },
    {
      provide: UNIT_OF_WORK,
      useFactory: (prisma: PrismaService | null) =>
        prisma ? new PrismaUnitOfWork(prisma) : new InMemoryUnitOfWork(),
      inject: [PrismaService],
    },
  ],
  exports: [PrismaService, UNIT_OF_WORK],
})
export class DatabaseModule {}
