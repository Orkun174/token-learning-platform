import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import {
  DISPUTES_REPOSITORY,
  type DisputesRepository,
} from './disputes.repository';
import {
  DISPUTE_REASONS,
  type Dispute,
  type DisputeReason,
  type NewDisputeDto,
} from './disputes.types';

const VALID_DISPUTE_REASONS: ReadonlySet<string> = new Set(DISPUTE_REASONS);

/**
 * Disputes component (C4 Level 3, US-13 / BR-08, BR-13).
 * Allows a pupil to open a dispute up to and including `disputeDeadline`,
 * locking the booking in DISPUTED status so held tokens are not auto-released.
 */
@Injectable()
export class DisputesService {
  constructor(
    private readonly bookingsService: BookingsService,
    @Inject(DISPUTES_REPOSITORY)
    private readonly disputesRepo: DisputesRepository,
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
}
