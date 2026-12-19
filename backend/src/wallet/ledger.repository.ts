import { HttpStatus } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import type {
  LedgerAccount,
  LedgerEntryDto,
  LedgerTransactionRecord,
  RecordTransactionInput,
  RecordTransactionResult,
  WalletBalance,
  WalletRecord,
} from './wallet.types';

export const LEDGER_REPOSITORY = Symbol('LEDGER_REPOSITORY');
export const PLATFORM_WALLET_ID = 'wlt-platform';

/**
 * Append-only double-entry ledger (ADR-04, docs/architecture/data-model.md).
 * `LedgerStore` keeps it in memory, `PrismaLedgerRepository` in PostgreSQL.
 * Both apply the same rules from this file before they write anything.
 */
export interface LedgerRepository {
  getPlatformWalletId(): string;
  ensureUserWallet(userId: string): Promise<WalletRecord>;
  /**
   * Records one balanced transaction. A transaction whose `uniqueKey` already
   * exists is not recorded again: the call returns it with `applied: false`.
   */
  recordTransaction(
    input: RecordTransactionInput,
  ): Promise<RecordTransactionResult>;
  getBalance(userId: string): Promise<WalletBalance>;
  listUserTransactions(
    userId: string,
    limit: number,
  ): Promise<LedgerEntryDto[]>;
}

export interface AccountSums {
  available: number;
  held: number;
}

/** Checks the shape of a transaction: at least two non-zero integer entries adding up to 0 (BR-04). */
export function assertBalancedTransaction(input: RecordTransactionInput): void {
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
}

export function unknownWallet(walletId: string): ProblemException {
  return new ProblemException(
    HttpStatus.INTERNAL_SERVER_ERROR,
    'Unknown wallet',
    'WALLET_NOT_FOUND',
    `Wallet ${walletId} does not exist`,
  );
}

/** Sums the entries of `input` per wallet, for the wallets in `walletIds`. */
export function deltasByWallet(
  input: RecordTransactionInput,
  walletIds: ReadonlySet<string>,
): Map<string, AccountSums> {
  const deltas = new Map<string, AccountSums>();
  for (const entry of input.entries) {
    if (!walletIds.has(entry.walletId)) {
      continue;
    }
    const delta = deltas.get(entry.walletId) ?? { available: 0, held: 0 };
    addToSums(delta, entry.account, entry.amount);
    deltas.set(entry.walletId, delta);
  }
  return deltas;
}

export function addToSums(
  sums: AccountSums,
  account: LedgerAccount,
  amount: number,
): void {
  if (account === 'AVAILABLE') {
    sums.available += amount;
  } else {
    sums.held += amount;
  }
}

/** BR-02: neither part of a user wallet may become negative. */
export function assertNonNegative(
  current: AccountSums,
  delta: AccountSums,
): void {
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

/**
 * The amount shown to the user for one transaction: the movement of the
 * available balance when there is one (ESCROW_HOLD shows -10 for the pupil,
 * as in openapi.yaml), otherwise the movement of the held balance.
 */
export function userFacingAmount(
  walletLines: ReadonlyArray<{ account: LedgerAccount; amount: number }>,
): number {
  const available = walletLines.filter((line) => line.account === 'AVAILABLE');
  const selected = available.length > 0 ? available : walletLines;
  return selected.reduce((total, line) => total + line.amount, 0);
}

export function toLedgerEntryDto(
  tx: LedgerTransactionRecord,
  walletId: string,
): LedgerEntryDto {
  return {
    id: tx.id,
    type: tx.type,
    amount: userFacingAmount(tx.entries.filter((e) => e.walletId === walletId)),
    bookingId: tx.bookingId,
    createdAt: tx.createdAt,
  };
}
