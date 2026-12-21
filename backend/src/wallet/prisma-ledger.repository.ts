import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import {
  AccountSums,
  LedgerRepository,
  PLATFORM_WALLET_ID,
  addToSums,
  assertBalancedTransaction,
  assertNonNegative,
  deltasByWallet,
  toLedgerEntryDto,
  unknownWallet,
} from './ledger.repository';
import type {
  LedgerEntryDto,
  LedgerTransactionRecord,
  RecordTransactionInput,
  RecordTransactionResult,
  WalletBalance,
  WalletKind,
  WalletRecord,
} from './wallet.types';

type TransactionWithEntries = Prisma.LedgerTransactionGetPayload<{
  include: { entries: true };
}>;

function toRecord(tx: TransactionWithEntries): LedgerTransactionRecord {
  return {
    id: tx.id,
    type: tx.type,
    uniqueKey: tx.uniqueKey,
    bookingId: tx.bookingId,
    createdBy: tx.createdBy,
    createdAt: tx.createdAt.toISOString(),
    sequence: tx.sequence,
    entries: tx.entries.map((entry) => ({
      id: entry.id,
      transactionId: entry.transactionId,
      walletId: entry.walletId,
      account: entry.account,
      amount: entry.amount,
    })),
  };
}

/**
 * PostgreSQL implementation of the double-entry ledger (ADR-03, ADR-04).
 *
 * The database enforces the same rules as a last line of defence: the entries
 * of a transaction add up to 0 and no user wallet goes negative (deferred
 * trigger), rows are append-only, and `unique_key` is unique. The repository
 * checks them first so callers get the documented 409 instead of a database
 * error, and locks the wallets it writes so two requests cannot both pass the
 * balance check (BR-02).
 */
export class PrismaLedgerRepository implements LedgerRepository {
  constructor(private readonly prisma: PrismaService) {}

  getPlatformWalletId(): string {
    return PLATFORM_WALLET_ID;
  }

  async ensureUserWallet(userId: string): Promise<WalletRecord> {
    // ON CONFLICT DO NOTHING keeps an open transaction usable when two
    // requests create the same wallet at the same time.
    await this.prisma.db.$executeRaw`
      INSERT INTO wallets (id, user_id, kind)
      VALUES (${`wlt-${userId}`}, ${userId}, 'USER')
      ON CONFLICT DO NOTHING`;
    const wallet = await this.prisma.db.wallet.findUniqueOrThrow({
      where: { userId },
    });
    return {
      id: wallet.id,
      userId: wallet.userId,
      kind: wallet.kind,
    };
  }

  recordTransaction(
    input: RecordTransactionInput,
  ): Promise<RecordTransactionResult> {
    return this.prisma.transaction(() => this.recordInTransaction(input));
  }

  private async recordInTransaction(
    input: RecordTransactionInput,
  ): Promise<RecordTransactionResult> {
    const db = this.prisma.db;
    const existing = await this.findByUniqueKey(input.uniqueKey);
    if (existing) {
      return { applied: false, transaction: existing };
    }

    assertBalancedTransaction(input);
    await this.ensurePlatformWallet();

    // ORDER BY locks the wallets in a fixed order, so concurrent transactions
    // cannot deadlock.
    const walletIds = [...new Set(input.entries.map((e) => e.walletId))];
    const wallets = await db.$queryRaw<Array<{ id: string; kind: WalletKind }>>`
      SELECT id, kind FROM wallets
      WHERE id IN (${Prisma.join(walletIds)})
      ORDER BY id
      FOR UPDATE`;
    const found = new Set(wallets.map((w) => w.id));
    const missing = walletIds.find((id) => !found.has(id));
    if (missing) {
      throw unknownWallet(missing);
    }

    const userWalletIds = new Set(
      wallets.filter((w) => w.kind === 'USER').map((w) => w.id),
    );
    const current = await this.sumsByWallet([...userWalletIds]);
    for (const [walletId, delta] of deltasByWallet(input, userWalletIds)) {
      assertNonNegative(
        current.get(walletId) ?? { available: 0, held: 0 },
        delta,
      );
    }

    // A request that lost a race for the same uniqueKey inserts nothing here
    // and returns the transaction the other request recorded.
    const id = randomUUID();
    const createdAt = input.createdAt ? new Date(input.createdAt) : new Date();
    const inserted = await db.$queryRaw<Array<{ id: string }>>`
      INSERT INTO ledger_transactions (id, type, unique_key, booking_id, created_by, created_at)
      VALUES (${id}, ${input.type}::"LedgerEntryType", ${input.uniqueKey},
              ${input.bookingId ?? null}, ${input.createdBy}::"ActorType", ${createdAt})
      ON CONFLICT (unique_key) DO NOTHING
      RETURNING id`;
    if (inserted.length === 0) {
      const winner = await this.findByUniqueKey(input.uniqueKey);
      return { applied: false, transaction: winner! };
    }

    await db.ledgerEntry.createMany({
      data: input.entries.map((entry) => ({
        id: randomUUID(),
        transactionId: id,
        walletId: entry.walletId,
        account: entry.account,
        amount: entry.amount,
      })),
    });

    const record = await db.ledgerTransaction.findUniqueOrThrow({
      where: { id },
      include: { entries: { orderBy: { id: 'asc' } } },
    });
    return { applied: true, transaction: toRecord(record) };
  }

  async getBalance(userId: string): Promise<WalletBalance> {
    const wallet = await this.prisma.db.wallet.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!wallet) {
      return { userId, tokenBalance: 0, heldTokens: 0 };
    }
    const sums = (await this.sumsByWallet([wallet.id])).get(wallet.id) ?? {
      available: 0,
      held: 0,
    };
    return { userId, tokenBalance: sums.available, heldTokens: sums.held };
  }

  async listUserTransactions(
    userId: string,
    limit: number,
  ): Promise<LedgerEntryDto[]> {
    const wallet = await this.prisma.db.wallet.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!wallet) {
      return [];
    }
    const transactions = await this.prisma.db.ledgerTransaction.findMany({
      where: { entries: { some: { walletId: wallet.id } } },
      include: { entries: true },
      orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }],
      take: limit,
    });
    return transactions.map((tx) => toLedgerEntryDto(toRecord(tx), wallet.id));
  }

  private async ensurePlatformWallet(): Promise<void> {
    await this.prisma.db.$executeRaw`
      INSERT INTO wallets (id, user_id, kind)
      VALUES (${PLATFORM_WALLET_ID}, NULL, 'PLATFORM')
      ON CONFLICT DO NOTHING`;
  }

  private async findByUniqueKey(
    uniqueKey: string,
  ): Promise<LedgerTransactionRecord | undefined> {
    const tx = await this.prisma.db.ledgerTransaction.findUnique({
      where: { uniqueKey },
      include: { entries: { orderBy: { id: 'asc' } } },
    });
    return tx ? toRecord(tx) : undefined;
  }

  private async sumsByWallet(
    walletIds: string[],
  ): Promise<Map<string, AccountSums>> {
    const result = new Map<string, AccountSums>();
    if (walletIds.length === 0) {
      return result;
    }
    const rows = await this.prisma.db.ledgerEntry.groupBy({
      by: ['walletId', 'account'],
      where: { walletId: { in: walletIds } },
      _sum: { amount: true },
    });
    for (const row of rows) {
      const sums = result.get(row.walletId) ?? { available: 0, held: 0 };
      addToSums(sums, row.account, row._sum.amount ?? 0);
      result.set(row.walletId, sums);
    }
    return result;
  }
}
