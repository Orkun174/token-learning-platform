import { Injectable } from '@nestjs/common';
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
import {
  LedgerEntryDto,
  LedgerEntryLine,
  LedgerTransactionRecord,
  RecordTransactionInput,
  RecordTransactionResult,
  WalletBalance,
  WalletRecord,
} from './wallet.types';

export { PLATFORM_WALLET_ID } from './ledger.repository';

/**
 * In-memory implementation of the append-only double-entry ledger (ADR-04),
 * used when `DATABASE_URL` is not set and by the unit tests.
 * `PrismaLedgerRepository` is the PostgreSQL implementation.
 *
 * Invariants enforced on every write:
 * - Every transaction's entries sum to 0 (BR-04).
 * - No entry has amount === 0.
 * - `uniqueKey` guarantees idempotency (NFR-08).
 * - User wallets never drop below 0 in AVAILABLE or HELD (BR-02).
 * - Balances are always derived from ledger entries (BR-03, NFR-07).
 */
@Injectable()
export class LedgerStore implements LedgerRepository {
  private readonly walletsById = new Map<string, WalletRecord>();
  private readonly walletIdByUserId = new Map<string, string>();
  private readonly transactionsByUniqueKey = new Map<
    string,
    LedgerTransactionRecord
  >();
  private readonly transactions: LedgerTransactionRecord[] = [];
  private sequence = 0;
  private entryCounter = 0;

  constructor() {
    this.walletsById.set(PLATFORM_WALLET_ID, {
      id: PLATFORM_WALLET_ID,
      userId: null,
      kind: 'PLATFORM',
    });
  }

  getPlatformWalletId(): string {
    return PLATFORM_WALLET_ID;
  }

  ensureUserWallet(userId: string): Promise<WalletRecord> {
    return Promise.resolve(this.ensureUserWalletSync(userId));
  }

  private ensureUserWalletSync(userId: string): WalletRecord {
    const existingId = this.walletIdByUserId.get(userId);
    if (existingId) {
      return this.walletsById.get(existingId)!;
    }

    const wallet: WalletRecord = {
      id: `wlt-${userId}`,
      userId,
      kind: 'USER',
    };
    this.walletsById.set(wallet.id, wallet);
    this.walletIdByUserId.set(userId, wallet.id);
    return wallet;
  }

  recordTransaction(
    input: RecordTransactionInput,
  ): Promise<RecordTransactionResult> {
    try {
      return Promise.resolve(this.recordTransactionSync(input));
    } catch (error) {
      return Promise.reject(error as Error);
    }
  }

  private recordTransactionSync(
    input: RecordTransactionInput,
  ): RecordTransactionResult {
    const existing = this.transactionsByUniqueKey.get(input.uniqueKey);
    if (existing) {
      return { applied: false, transaction: existing };
    }

    assertBalancedTransaction(input);
    for (const entry of input.entries) {
      if (!this.walletsById.has(entry.walletId)) {
        throw unknownWallet(entry.walletId);
      }
    }

    // Check non-negative balance constraint for every affected USER wallet (BR-02).
    const userWalletIds = new Set(
      input.entries
        .map((entry) => entry.walletId)
        .filter((id) => this.walletsById.get(id)?.kind === 'USER'),
    );
    for (const [walletId, delta] of deltasByWallet(input, userWalletIds)) {
      assertNonNegative(this.computeWalletSums(walletId), delta);
    }

    this.sequence += 1;
    const txId = `txn-${this.sequence}`;
    const createdAt = input.createdAt ?? new Date().toISOString();
    const lines: LedgerEntryLine[] = input.entries.map((entry) => {
      this.entryCounter += 1;
      return Object.freeze({
        id: `le-${this.entryCounter}`,
        transactionId: txId,
        walletId: entry.walletId,
        account: entry.account,
        amount: entry.amount,
      });
    });

    const record: LedgerTransactionRecord = Object.freeze({
      id: txId,
      type: input.type,
      uniqueKey: input.uniqueKey,
      bookingId: input.bookingId ?? null,
      createdBy: input.createdBy,
      createdAt,
      sequence: this.sequence,
      entries: Object.freeze(lines),
    });

    this.transactions.push(record);
    this.transactionsByUniqueKey.set(record.uniqueKey, record);
    return { applied: true, transaction: record };
  }

  getBalance(userId: string): Promise<WalletBalance> {
    const walletId = this.walletIdByUserId.get(userId);
    if (!walletId) {
      return Promise.resolve({ userId, tokenBalance: 0, heldTokens: 0 });
    }
    const sums = this.computeWalletSums(walletId);
    return Promise.resolve({
      userId,
      tokenBalance: sums.available,
      heldTokens: sums.held,
    });
  }

  listUserTransactions(
    userId: string,
    limit: number,
  ): Promise<LedgerEntryDto[]> {
    const walletId = this.walletIdByUserId.get(userId);
    if (!walletId) {
      return Promise.resolve([]);
    }

    const userTransactions = this.transactions.filter((tx) =>
      tx.entries.some((e) => e.walletId === walletId),
    );
    userTransactions.sort((a, b) => {
      const byTime = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return byTime !== 0 ? byTime : b.sequence - a.sequence;
    });

    return Promise.resolve(
      userTransactions
        .slice(0, limit)
        .map((tx) => toLedgerEntryDto(tx, walletId)),
    );
  }

  private computeWalletSums(walletId: string): AccountSums {
    const sums: AccountSums = { available: 0, held: 0 };
    for (const tx of this.transactions) {
      for (const entry of tx.entries) {
        if (entry.walletId === walletId) {
          addToSums(sums, entry.account, entry.amount);
        }
      }
    }
    return sums;
  }
}
