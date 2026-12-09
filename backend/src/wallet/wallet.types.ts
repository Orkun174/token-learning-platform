export type WalletKind = 'USER' | 'PLATFORM';

export type LedgerAccount = 'AVAILABLE' | 'HELD';

export type LedgerEntryType =
  | 'WELCOME_GRANT'
  | 'ESCROW_HOLD'
  | 'ESCROW_RELEASE'
  | 'ESCROW_REFUND'
  | 'CONTENT_REWARD'
  | 'ADMIN_CORRECTION';

export type LedgerActorType = 'USER' | 'ADMIN' | 'SYSTEM';

export interface WalletRecord {
  id: string;
  userId: string | null;
  kind: WalletKind;
}

export interface LedgerEntryLine {
  id: string;
  transactionId: string;
  walletId: string;
  account: LedgerAccount;
  amount: number;
}

export interface LedgerTransactionRecord {
  id: string;
  type: LedgerEntryType;
  uniqueKey: string;
  bookingId: string | null;
  createdBy: LedgerActorType;
  createdAt: string;
  sequence: number;
  entries: ReadonlyArray<LedgerEntryLine>;
}

/** Matches `components.schemas.WalletBalance` in openapi.yaml. */
export interface WalletBalance {
  userId: string;
  tokenBalance: number;
  heldTokens: number;
}

/** Matches `components.schemas.LedgerEntry` in openapi.yaml. */
export interface LedgerEntryDto {
  id: string;
  type: LedgerEntryType;
  amount: number;
  bookingId: string | null;
  createdAt: string;
}

export interface RecordTransactionInput {
  type: LedgerEntryType;
  uniqueKey: string;
  bookingId?: string | null;
  createdBy: LedgerActorType;
  createdAt?: string;
  entries: ReadonlyArray<{
    walletId: string;
    account: LedgerAccount;
    amount: number;
  }>;
}

export interface RecordTransactionResult {
  applied: boolean;
  transaction: LedgerTransactionRecord;
}
