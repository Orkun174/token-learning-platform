import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import {
  RATINGS_REPOSITORY,
  type RatingsRepository,
} from './ratings.repository';
import { RatingsSummaryService } from './ratings-summary.service';
import type { NewRatingDto, Rating, UserRatingSummary } from './ratings.types';

export const MIN_RATING_SCORE = 1;
export const MAX_RATING_SCORE = 5;

/**
 * Ratings component (C4 Level 3, US-17 / BR-09).
 * Each participant of a completed lesson may rate the other participant once
 * with an integer score from 1 to 5.
 */
@Injectable()
export class RatingsService {
  private readonly summary: RatingsSummaryService;

  constructor(
    private readonly bookingsService: BookingsService,
    @Inject(RATINGS_REPOSITORY)
    private readonly ratingsRepo: RatingsRepository,
  ) {
    this.summary = new RatingsSummaryService(ratingsRepo);
  }

  async rateBooking(
    raterId: string,
    bookingId: string,
    body: NewRatingDto,
  ): Promise<Rating> {
    if (!body || typeof body !== 'object') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'Request body must be a JSON object',
      );
    }

    const { score, comment } = body;
    if (
      typeof score !== 'number' ||
      !Number.isInteger(score) ||
      score < MIN_RATING_SCORE ||
      score > MAX_RATING_SCORE
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `score must be an integer between ${MIN_RATING_SCORE} and ${MAX_RATING_SCORE}`,
      );
    }

    if (comment !== undefined && typeof comment !== 'string') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'comment must be a string',
      );
    }

    // Enforces 404 NOT_FOUND and participant-only 403 FORBIDDEN via BookingsService (ADR-01).
    const booking = await this.bookingsService.getBooking(raterId, bookingId);

    if (booking.status !== 'COMPLETED') {
      throw new ProblemException(
        HttpStatus.CONFLICT,
        'Invalid status transition',
        'INVALID_STATUS_TRANSITION',
        'Only a completed lesson can be rated.',
      );
    }

    const existing = await this.ratingsRepo.findByBookingAndRater(
      booking.id,
      raterId,
    );
    if (existing) {
      throw this.alreadyRated();
    }

    const rateeId =
      booking.pupilId === raterId ? booking.educatorId : booking.pupilId;
    const trimmedComment =
      comment !== undefined && comment.trim().length > 0
        ? comment.trim()
        : undefined;

    // Two parallel requests can both pass the check above; the unique
    // (booking, rater) key lets only one of them save.
    const saved = await this.ratingsRepo.saveIfAbsent({
      bookingId: booking.id,
      raterId,
      rateeId,
      score,
      ...(trimmedComment !== undefined ? { comment: trimmedComment } : {}),
    });
    if (!saved) {
      throw this.alreadyRated();
    }
    return saved;
  }

  private alreadyRated(): ProblemException {
    return new ProblemException(
      HttpStatus.CONFLICT,
      'Already rated',
      'ALREADY_RATED',
      'You have already rated this lesson',
    );
  }

  /**
   * Computes a user's current rating average and count from received ratings (T-28).
   */
  getUserRatingSummary(userId: string): Promise<UserRatingSummary> {
    return this.summary.getUserRatingSummary(userId);
  }
}
