import { PrismaService } from './prisma.service';

export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');

/**
 * Runs a piece of work as one unit: with PostgreSQL it is one database
 * transaction, so a booking status change and its ledger entries are saved
 * together or not at all (NFR-07). Calls nested inside an open unit join it.
 */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}

/**
 * In-memory stores have no transactions. Every service checks its rules
 * before it writes anything, so a failed check leaves the stores unchanged.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}

export class PrismaUnitOfWork implements UnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.prisma.transaction(work);
  }
}
