export type DisputeReason =
  'EDUCATOR_ABSENT' | 'LESSON_NOT_DELIVERED' | 'OTHER';

export const DISPUTE_REASONS: readonly DisputeReason[] = [
  'EDUCATOR_ABSENT',
  'LESSON_NOT_DELIVERED',
  'OTHER',
];

export type DisputeStatus = 'OPEN' | 'RESOLVED_REFUND' | 'RESOLVED_RELEASE';

export const DISPUTE_STATUSES: readonly DisputeStatus[] = [
  'OPEN',
  'RESOLVED_REFUND',
  'RESOLVED_RELEASE',
];

export type DisputeDecision =
  'RESOLVED_REFUND' | 'RESOLVED_RELEASE' | 'NO_SHOW';

export const DISPUTE_DECISIONS: readonly DisputeDecision[] = [
  'RESOLVED_REFUND',
  'RESOLVED_RELEASE',
  'NO_SHOW',
];

/** Matches `components.schemas.DisputeResolution` in openapi.yaml. */
export interface DisputeResolution {
  decision: DisputeDecision;
  note?: string;
}

/** Matches `components.schemas.NewDispute` in openapi.yaml. */
export interface NewDisputeDto {
  reason?: unknown;
  details?: unknown;
}

export interface ResolveDisputeDto {
  decision?: unknown;
  note?: unknown;
}

/** Matches `components.schemas.Dispute` in openapi.yaml. */
export interface Dispute {
  id: string;
  bookingId: string;
  reason: DisputeReason;
  status: DisputeStatus;
  details?: string;
  resolution: DisputeResolution | null;
  createdAt: string;
  resolvedAt: string | null;
}
