import { Inject, Injectable } from '@nestjs/common';
import {
  RATINGS_REPOSITORY,
  type RatingsRepository,
} from './ratings.repository';
import type { UserRatingSummary } from './ratings.types';

/**
 * Read-only rating aggregation service kept in a leaf module so LessonsModule
 * can read educator ratings without creating a circular dependency on BookingsModule.
 */
@Injectable()
export class RatingsSummaryService {
  constructor(
    @Inject(RATINGS_REPOSITORY)
    private readonly ratingsRepo: RatingsRepository,
  ) {}

  getUserRatingSummary(userId: string): UserRatingSummary {
    const received = this.ratingsRepo.listByRatee(userId);
    if (received.length === 0) {
      return { userId, ratingAverage: 0, ratingCount: 0 };
    }
    const total = received.reduce((sum, item) => sum + item.score, 0);
    const ratingAverage = Math.round((total / received.length) * 100) / 100;
    return {
      userId,
      ratingAverage,
      ratingCount: received.length,
    };
  }
}
