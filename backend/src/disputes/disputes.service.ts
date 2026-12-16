import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import {
  DISPUTES_REPOSITORY,
  type DisputesRepository,
} from './disputes.repository';
import {
  DISPUTE_DECISIONS,
  DISPUTE_REASONS,
  type Dispute,
  type DisputeDecision,
  type DisputeReason,
  type DisputeStatus,
  type NewDisputeDto,
  type ResolveDisputeDto,
} from './disputes.types';

const VALID_DISPUTE_REASONS: ReadonlySet<string> = new Set(DISPUTE_REASONS);
const VALID_DISPUTE_DECISIONS: ReadonlySet<string> = new Set(DISPUTE_DECISIONS);

export const DEFAULT_DISPUTES_LIMIT = 20;
export const MIN_DISPUTES_LIMIT = 1;
export const MAX_DISPUTES_LIMIT = 100;
export const MAX_RESOLUTION_NOTE_LENGTH = 1000;

/**
 * Disputes component (C4 Level 3, US-13 & US-14 / BR-08, BR-13).
 * Allows pupils to open disputes up to `disputeDeadline` and administrators
 * to resolve them with compensating ledger entries and audit log records.
 */
@Injectable()
export class DisputesService {
  private readonly locksByDisputeId = new Map<string, Promise<unknown>>();

  constructor(
    private readonly bookingsService: BookingsService,
    @Inject(DISPUTES_REPOSITORY)
    private readonly disputesRepo: DisputesRepository,
    @Optional()
    private readonly auditService?: AuditService,
  ) {}

  async openDispute(
    pupilId: string,
    bookingId: string,
    body: NewDisputeDto,
    now: Date = new Date(),
  ): Promise<Dispute> {
    if (!body || typeof body !== 'object') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'Request body must be a JSON object',
      );
    }

    const { reason, details } = body;
    if (typeof reason !== 'string' || !VALID_DISPUTE_REASONS.has(reason)) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `reason must be one of ${DISPUTE_REASONS.join(', ')}`,
      );
    }

    if (details !== undefined && typeof details !== 'string') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'details must be a string',
      );
    }

    await this.bookingsService.markDisputed(pupilId, bookingId, now);

    const trimmedDetails =
      details !== undefined && details.trim().length > 0
        ? details.trim()
        : undefined;

    return this.disputesRepo.save({
      bookingId,
      reason: reason as DisputeReason,
      status: 'OPEN',
      ...(trimmedDetails !== undefined ? { details: trimmedDetails } : {}),
      resolution: null,
      createdAt: now.toISOString(),
      resolvedAt: null,
    });
  }

  /**
   * Lists disputes oldest first for administrator review (`GET /admin/disputes`).
   */
  listDisputes(
    filters: { status?: DisputeStatus; limit?: number } = {},
  ): Dispute[] {
    const limit = filters.limit ?? DEFAULT_DISPUTES_LIMIT;
    if (
      !Number.isInteger(limit) ||
      limit < MIN_DISPUTES_LIMIT ||
      limit > MAX_DISPUTES_LIMIT
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `limit must be an integer between ${MIN_DISPUTES_LIMIT} and ${MAX_DISPUTES_LIMIT}`,
      );
    }

    const filtered = this.disputesRepo
      .listAll()
      .filter(
        (dispute) =>
          filters.status === undefined || dispute.status === filters.status,
      );

    filtered.sort((a, b) => {
      const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      if (diff !== 0) {
        return diff;
      }
      return a.id.localeCompare(b.id);
    });

    return filtered.slice(0, limit);
  }

  /**
   * US-14 (T-31, T-32, FR-21): Resolves an OPEN dispute by refunding the pupil
   * or paying the educator via a compensating ledger entry and recording an
   * audit log entry. Serialized per disputeId so double clicks cannot pay twice.
   */
  async resolveDispute(
    adminId: string,
    disputeId: string,
    body: ResolveDisputeDto,
    now: Date = new Date(),
  ): Promise<Dispute> {
    if (!body || typeof body !== 'object') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'Request body must be a JSON object',
      );
    }

    const { decision, note } = body;
    if (
      typeof decision !== 'string' ||
      !VALID_DISPUTE_DECISIONS.has(decision)
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `decision must be one of ${DISPUTE_DECISIONS.join(', ')}`,
      );
    }

    if (
      note !== undefined &&
      (typeof note !== 'string' || note.length > MAX_RESOLUTION_NOTE_LENGTH)
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `note must be a string of at most ${MAX_RESOLUTION_NOTE_LENGTH} characters`,
      );
    }

    const validatedDecision = decision as DisputeDecision;
    const trimmedNote =
      note !== undefined && note.trim().length > 0 ? note.trim() : undefined;

    return this.withDisputeLock(disputeId, async () => {
      const dispute = this.disputesRepo.findById(disputeId);
      if (!dispute) {
        throw new ProblemException(
          HttpStatus.NOT_FOUND,
          'Not found',
          'NOT_FOUND',
          `Dispute ${disputeId} was not found`,
        );
      }

      if (dispute.status !== 'OPEN') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Dispute already resolved',
          'DISPUTE_ALREADY_RESOLVED',
          'This dispute has already been resolved',
        );
      }

      await this.bookingsService.resolveDisputedBooking(
        dispute.bookingId,
        validatedDecision,
      );

      const nextDisputeStatus: DisputeStatus =
        validatedDecision === 'RESOLVED_RELEASE'
          ? 'RESOLVED_RELEASE'
          : 'RESOLVED_REFUND';

      const resolvedAt = now.toISOString();
      const updated = this.disputesRepo.update({
        ...dispute,
        status: nextDisputeStatus,
        resolution: {
          decision: validatedDecision,
          ...(trimmedNote !== undefined ? { note: trimmedNote } : {}),
        },
        resolvedAt,
      });

      this.auditService?.record({
        action: 'DISPUTE_RESOLVED',
        actorType: 'ADMIN',
        actorId: adminId,
        targetType: 'DISPUTE',
        targetId: updated.id,
        details: trimmedNote
          ? `decision=${validatedDecision}; bookingId=${updated.bookingId}; note=${trimmedNote}`
          : `decision=${validatedDecision}; bookingId=${updated.bookingId}`,
        createdAt: resolvedAt,
      });

      return updated;
    });
  }

  private withDisputeLock<T>(
    disputeId: string,
    fn: () => T | Promise<T>,
  ): Promise<T> {
    const previous = this.locksByDisputeId.get(disputeId) ?? Promise.resolve();
    const next = previous.then(
      () => fn(),
      () => fn(),
    );
    const cleanup = next
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        if (this.locksByDisputeId.get(disputeId) === cleanup) {
          this.locksByDisputeId.delete(disputeId);
        }
      });
    this.locksByDisputeId.set(disputeId, cleanup);
    return next;
  }
}
