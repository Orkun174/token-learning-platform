import { HttpStatus, Injectable } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LedgerStore } from './ledger.store';
import {
  LedgerEntryDto,
  LedgerTransactionRecord,
  WalletBalance,
} from './wallet.types';

export const DEFAULT_WELCOME_GRANT_TOKENS = 10;
export const DEFAULT_TRANSACTIONS_LIMIT = 20;
export const MIN_TRANSACTIONS_LIMIT = 1;
export const MAX_TRANSACTIONS_LIMIT = 100;

@Injectable()
export class WalletService {
  constructor(private readonly ledgerStore: LedgerStore) {}

  /** US-04 (T-04): Derive tokenBalance and heldTokens from the ledger. */
  getBalance(userId: string): WalletBalance {
    return this.ledgerStore.getBalance(userId);
  }

  /**
   * US-03 (T-06): Grant WELCOME_GRANT once from the platform account.
   * Idempotent via uniqueKey `welcome:{userId}` so repeated sign-ins grant nothing.
   */
  grantWelcomeBalance(
    userId: string,
    amount = DEFAULT_WELCOME_GRANT_TOKENS,
  ): { granted: boolean; transaction: LedgerTransactionRecord } {
    const userWallet = this.ledgerStore.ensureUserWallet(userId);
    const result = this.ledgerStore.recordTransaction({
      type: 'WELCOME_GRANT',
      uniqueKey: `welcome:${userId}`,
      bookingId: null,
      createdBy: 'SYSTEM',
      entries: [
        {
          walletId: this.ledgerStore.getPlatformWalletId(),
          account: 'AVAILABLE',
          amount: -amount,
        },
        {
          walletId: userWallet.id,
          account: 'AVAILABLE',
          amount,
        },
      ],
    });
    return { granted: result.applied, transaction: result.transaction };
  }

  /**
   * US-11 (T-21): Return the held tokens of a cancelled booking to the pupil
   * by moving them from HELD back to AVAILABLE in one balanced transaction.
   * Idempotent via uniqueKey `refund:{bookingId}`: a repeated call records
   * nothing and returns `refunded: false`.
   */
  refundEscrow(
    pupilId: string,
    bookingId: string,
    tokenCost: number,
  ): { refunded: boolean; transaction: LedgerTransactionRecord } {
    const pupilWallet = this.ledgerStore.ensureUserWallet(pupilId);
    const result = this.ledgerStore.recordTransaction({
      type: 'ESCROW_REFUND',
      uniqueKey: `refund:${bookingId}`,
      bookingId,
      createdBy: 'USER',
      entries: [
        {
          walletId: pupilWallet.id,
          account: 'HELD',
          amount: -tokenCost,
        },
        {
          walletId: pupilWallet.id,
          account: 'AVAILABLE',
          amount: tokenCost,
        },
      ],
    });
    return { refunded: result.applied, transaction: result.transaction };
  }

  /**
   * US-10 (T-17): Move pupil tokens from AVAILABLE to HELD in a single balanced transaction.
   * Idempotent via uniqueKey `hold:{bookingId}`.
   */
  holdEscrow(
    pupilId: string,
    bookingId: string,
    tokenCost: number,
  ): LedgerTransactionRecord {
    const pupilWallet = this.ledgerStore.ensureUserWallet(pupilId);
    const result = this.ledgerStore.recordTransaction({
      type: 'ESCROW_HOLD',
      uniqueKey: `hold:${bookingId}`,
      bookingId,
      createdBy: 'USER',
      entries: [
        {
          walletId: pupilWallet.id,
          account: 'AVAILABLE',
          amount: -tokenCost,
        },
        {
          walletId: pupilWallet.id,
          account: 'HELD',
          amount: tokenCost,
        },
      ],
    });
    return result.transaction;
  }

  /**
   * US-12 (T-20): Pay the educator for a completed lesson by moving the held
   * tokens from the pupil's HELD account to the educator's AVAILABLE account.
   * Idempotent via uniqueKey `release:{bookingId}`: a repeated call records
   * nothing and returns `released: false`.
   */
  releaseEscrow(
    pupilId: string,
    educatorId: string,
    bookingId: string,
    tokenCost: number,
  ): { released: boolean; transaction: LedgerTransactionRecord } {
    const pupilWallet = this.ledgerStore.ensureUserWallet(pupilId);
    const educatorWallet = this.ledgerStore.ensureUserWallet(educatorId);
    const result = this.ledgerStore.recordTransaction({
      type: 'ESCROW_RELEASE',
      uniqueKey: `release:${bookingId}`,
      bookingId,
      createdBy: 'SYSTEM',
      entries: [
        {
          walletId: pupilWallet.id,
          account: 'HELD',
          amount: -tokenCost,
        },
        {
          walletId: educatorWallet.id,
          account: 'AVAILABLE',
          amount: tokenCost,
        },
      ],
    });
    return { released: result.applied, transaction: result.transaction };
  }

  /**
   * US-05 (T-29, T-30): List ledger entries newest first with a validated limit (1–100).
   */
  listTransactions(
    userId: string,
    limit = DEFAULT_TRANSACTIONS_LIMIT,
  ): LedgerEntryDto[] {
    if (
      !Number.isInteger(limit) ||
      limit < MIN_TRANSACTIONS_LIMIT ||
      limit > MAX_TRANSACTIONS_LIMIT
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `limit must be an integer between ${MIN_TRANSACTIONS_LIMIT} and ${MAX_TRANSACTIONS_LIMIT}`,
      );
    }
    return this.ledgerStore.listUserTransactions(userId, limit);
  }
}
