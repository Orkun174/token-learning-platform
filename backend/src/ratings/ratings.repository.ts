import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Rating } from './ratings.types';

export const RATINGS_REPOSITORY = Symbol('RATINGS_REPOSITORY');

export interface RatingsRepository {
  findByBookingAndRater(
    bookingId: string,
    raterId: string,
  ): Promise<Rating | undefined>;
  /**
   * Saves the rating. Returns undefined when the rater has already rated the
   * booking, which the database reports through UNIQUE (booking_id, rater_id).
   */
  saveIfAbsent(rating: Omit<Rating, 'id'>): Promise<Rating | undefined>;
  listByRatee(rateeId: string): Promise<Rating[]>;
}

@Injectable()
export class InMemoryRatingsRepository implements RatingsRepository {
  private readonly ratingsByKey = new Map<string, Rating>();
  private counter = 0;

  findByBookingAndRater(
    bookingId: string,
    raterId: string,
  ): Promise<Rating | undefined> {
    const existing = this.ratingsByKey.get(`${bookingId}:${raterId}`);
    return Promise.resolve(existing ? { ...existing } : undefined);
  }

  saveIfAbsent(input: Omit<Rating, 'id'>): Promise<Rating | undefined> {
    const key = `${input.bookingId}:${input.raterId}`;
    if (this.ratingsByKey.has(key)) {
      return Promise.resolve(undefined);
    }
    this.counter += 1;
    const rating: Rating = { id: `rtg-${this.counter}`, ...input };
    this.ratingsByKey.set(key, rating);
    return Promise.resolve({ ...rating });
  }

  listByRatee(rateeId: string): Promise<Rating[]> {
    const result: Rating[] = [];
    for (const rating of this.ratingsByKey.values()) {
      if (rating.rateeId === rateeId) {
        result.push({ ...rating });
      }
    }
    return Promise.resolve(result);
  }
}

type RatingRow = {
  id: string;
  bookingId: string;
  raterId: string;
  rateeId: string;
  score: number;
  comment: string | null;
};

function toRating(row: RatingRow): Rating {
  return {
    id: row.id,
    bookingId: row.bookingId,
    raterId: row.raterId,
    rateeId: row.rateeId,
    score: row.score,
    ...(row.comment !== null ? { comment: row.comment } : {}),
  };
}

export class PrismaRatingsRepository implements RatingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByBookingAndRater(
    bookingId: string,
    raterId: string,
  ): Promise<Rating | undefined> {
    const row = await this.prisma.db.rating.findUnique({
      where: { bookingId_raterId: { bookingId, raterId } },
    });
    return row ? toRating(row) : undefined;
  }

  async saveIfAbsent(input: Omit<Rating, 'id'>): Promise<Rating | undefined> {
    const id = randomUUID();
    const inserted = await this.prisma.db.$queryRaw<Array<{ id: string }>>`
      INSERT INTO ratings (id, booking_id, rater_id, ratee_id, score, comment)
      VALUES (${id}, ${input.bookingId}, ${input.raterId}, ${input.rateeId},
              ${input.score}, ${input.comment ?? null})
      ON CONFLICT (booking_id, rater_id) DO NOTHING
      RETURNING id`;
    if (inserted.length === 0) {
      return undefined;
    }
    return toRating(
      await this.prisma.db.rating.findUniqueOrThrow({ where: { id } }),
    );
  }

  async listByRatee(rateeId: string): Promise<Rating[]> {
    const rows = await this.prisma.db.rating.findMany({
      where: { rateeId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toRating);
  }
}
