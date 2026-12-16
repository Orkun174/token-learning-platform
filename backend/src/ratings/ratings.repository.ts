import { Injectable } from '@nestjs/common';
import type { Rating } from './ratings.types';

export const RATINGS_REPOSITORY = Symbol('RATINGS_REPOSITORY');

export interface RatingsRepository {
  findByBookingAndRater(bookingId: string, raterId: string): Rating | undefined;
  save(rating: Omit<Rating, 'id'>): Rating;
  listByRatee(rateeId: string): Rating[];
}

@Injectable()
export class InMemoryRatingsRepository implements RatingsRepository {
  private readonly ratingsByKey = new Map<string, Rating>();
  private counter = 0;

  findByBookingAndRater(
    bookingId: string,
    raterId: string,
  ): Rating | undefined {
    const existing = this.ratingsByKey.get(`${bookingId}:${raterId}`);
    return existing ? { ...existing } : undefined;
  }

  save(input: Omit<Rating, 'id'>): Rating {
    this.counter += 1;
    const rating: Rating = {
      id: `rtg-${this.counter}`,
      ...input,
    };
    this.ratingsByKey.set(`${rating.bookingId}:${rating.raterId}`, rating);
    return { ...rating };
  }

  listByRatee(rateeId: string): Rating[] {
    const result: Rating[] = [];
    for (const rating of this.ratingsByKey.values()) {
      if (rating.rateeId === rateeId) {
        result.push({ ...rating });
      }
    }
    return result;
  }
}
