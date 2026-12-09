import { HttpStatus, Injectable } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import {
  LedgerEntryDto,
  LedgerEntryLine,
  LedgerTransactionRecord,
  RecordTransactionInput,
  RecordTransactionResult,
  WalletBalance,
  WalletRecord,
} from './wallet.types';

export const PLATFORM_WALLET_ID = 'wlt-platform';

/**
 * Append-only double-entry ledger store following ADR-04 and docs/architecture/data-model.md.
 *
 * Invariants enforced on every write:
 * - Every transaction's entries sum to 0 (BR-04).
 * - No entry has amount === 0.
 * - `uniqueKey` guarantees idempotency (NFR-08).
 * - User wallets never drop below 0 in AVAILABLE or HELD (BR-02).
 * - Balances are always derived from ledger entries (BR-03, NFR-07).
 */
@Injectable()
export class LedgerStore {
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

  ensureUserWallet(userId: string): WalletRecord {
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

  recordTransaction(input: RecordTransactionInput): RecordTransactionResult {
    const existing = this.transactionsByUniqueKey.get(input.uniqueKey);
    if (existing) {
      return { applied: false, transaction: existing };
    }

    if (input.entries.length < 2) {
      throw new ProblemException(
        HttpStatus.INTERNAL_SERVER_ERROR,
        'Unbalanced ledger transaction',
        'LEDGER_UNBALANCED',
        'A ledger transaction must contain at least two entries',
      );
    }

    let sum = 0;
    for (const entry of input.entries) {
      if (!Number.isInteger(entry.amount) || entry.amount === 0) {
        throw new ProblemException(
          HttpStatus.BAD_REQUEST,
          'Invalid ledger entry amount',
          'VALIDATION_ERROR',
          'Ledger entry amounts must be non-zero integers',
        );
      }
      if (!this.walletsById.has(entry.walletId)) {
        throw new ProblemException(
          HttpStatus.INTERNAL_SERVER_ERROR,
          'Unknown wallet',
          'WALLET_NOT_FOUND',
          `Wallet ${entry.walletId} does not exist`,
        );
      }
      sum += entry.amount;
    }

    if (sum !== 0) {
      throw new ProblemException(
        HttpStatus.INTERNAL_SERVER_ERROR,
        'Unbalanced ledger transaction',
        'LEDGER_UNBALANCED',
        'Ledger transaction entries must sum to zero',
      );
    }

    // Check non-negative balance constraint for every affected USER wallet (BR-02).
    const deltasByWallet = new Map<
      string,
      { available: number; held: number }
    >();
    for (const entry of input.entries) {
      const wallet = this.walletsById.get(entry.walletId)!;
      if (wallet.kind !== 'USER') {
        continue;
      }
      const delta = deltasByWallet.get(wallet.id) ?? { available: 0, held: 0 };
      if (entry.account === 'AVAILABLE') {
        delta.available += entry.amount;
      } else {
        delta.held += entry.amount;
      }
      deltasByWallet.set(wallet.id, delta);
    }

    for (const [walletId, delta] of deltasByWallet.entries()) {
      const current = this.computeWalletSums(walletId);
      if (current.available + delta.available < 0) {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Insufficient tokens',
          'INSUFFICIENT_TOKENS',
          'Available token balance cannot become negative',
        );
      }
      if (current.held + delta.held < 0) {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Insufficient held tokens',
          'INSUFFICIENT_HELD_TOKENS',
          'Held token balance cannot become negative',
        );
      }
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

  getBalance(userId: string): WalletBalance {
    const walletId = this.walletIdByUserId.get(userId);
    if (!walletId) {
      return { userId, tokenBalance: 0, heldTokens: 0 };
    }
    const sums = this.computeWalletSums(walletId);
    return {
      userId,
      tokenBalance: sums.available,
      heldTokens: sums.held,
    };
  }

  listUserTransactions(userId: string, limit: number): LedgerEntryDto[] {
    const walletId = this.walletIdByUserId.get(userId);
    if (!walletId) {
      return [];
    }

    const userEntries: Array<{
      dto: LedgerEntryDto;
      createdAtMs: number;
      sequence: number;
    }> = [];

    for (const tx of this.transactions) {
      const walletLines = tx.entries.filter((e) => e.walletId === walletId);
      if (walletLines.length === 0) {
        continue;
      }

      // Represent the user-facing available balance movement when present
      // (e.g. ESCROW_HOLD shows -10 for the pupil, matching openapi.yaml);
      // fall back to HELD movement when only HELD was touched.
      const availableLines = walletLines.filter(
        (e) => e.account === 'AVAILABLE',
      );
      const selectedLines =
        availableLines.length > 0 ? availableLines : walletLines;
      const amount = selectedLines.reduce((acc, line) => acc + line.amount, 0);

      userEntries.push({
        dto: {
          id: tx.id,
          type: tx.type,
          amount,
          bookingId: tx.bookingId,
          createdAt: tx.createdAt,
        },
        createdAtMs: Date.parse(tx.createdAt),
        sequence: tx.sequence,
      });
    }

    userEntries.sort((a, b) => {
      if (b.createdAtMs !== a.createdAtMs) {
        return b.createdAtMs - a.createdAtMs;
      }
      return b.sequence - a.sequence;
    });

    return userEntries.slice(0, limit).map((item) => item.dto);
  }

  private computeWalletSums(walletId: string): {
    available: number;
    held: number;
  } {
    let available = 0;
    let held = 0;
    for (const tx of this.transactions) {
      for (const entry of tx.entries) {
        if (entry.walletId !== walletId) {
          continue;
        }
        if (entry.account === 'AVAILABLE') {
          available += entry.amount;
        } else {
          held += entry.amount;
        }
      }
    }
    return { available, held };
  }
}
