import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client';

/** The client a repository uses: the root client or the open transaction. */
export type PrismaDb = PrismaClient | Prisma.TransactionClient;

/**
 * Holds the Prisma client (ADR-03) and the transaction of the current call.
 *
 * `UnitOfWork.run` opens a database transaction and stores its client in an
 * AsyncLocalStorage, so every repository called inside it uses the same
 * transaction without passing it through each method.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  readonly root: PrismaClient;
  private readonly transactions =
    new AsyncLocalStorage<Prisma.TransactionClient>();

  constructor(connectionString: string = process.env.DATABASE_URL ?? '') {
    this.root = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }

  /** The client of the open transaction, or the root client outside one. */
  get db(): PrismaDb {
    return this.transactions.getStore() ?? this.root;
  }

  get inTransaction(): boolean {
    return this.transactions.getStore() !== undefined;
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return fn();
    }
    return this.root.$transaction((tx) => this.transactions.run(tx, fn), {
      maxWait: 10_000,
      timeout: 20_000,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.root.$disconnect();
    this.logger.log('Disconnected from PostgreSQL');
  }
}
