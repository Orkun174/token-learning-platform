import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { RatingsSummaryService } from '../ratings/ratings-summary.service';
import {
  PriceIndicator,
  PriceSuggestion,
  priceIndicator,
  priceRange,
  suggestPrice,
} from './pricing';

export type LessonLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export interface LessonRecord {
  id: string;
  educatorId: string;
  subject: string;
  level: LessonLevel;
  durationMinutes: number;
  price: number;
  description?: string;
  active: boolean;
}

export interface CreateLessonInput {
  id?: string;
  educatorId: string;
  subject: string;
  level: LessonLevel;
  durationMinutes: number;
  price: number;
  description?: string;
  active?: boolean;
}

export type NewLessonListing = Omit<
  CreateLessonInput,
  'id' | 'educatorId' | 'active'
>;

export type LessonListing = Omit<LessonRecord, 'active'> & {
  educatorRating?: number;
  suggestedPrice: number;
  priceIndicator: PriceIndicator;
};

export interface LessonSearchFilters {
  subject?: string;
  level?: LessonLevel;
  maxPrice?: number;
  minRating?: number;
}

/**
 * Modular lesson listing store exposing a clean service interface (ADR-01)
 * so BookingsModule can look up lesson metadata and server-side pricing.
 */
@Injectable()
export class LessonsService {
  private readonly lessonsById = new Map<string, LessonRecord>();
  private counter = 0;

  constructor(
    @Optional()
    private readonly ratingsSummary?: RatingsSummaryService,
  ) {}

  registerLesson(input: CreateLessonInput): LessonRecord {
    this.counter += 1;
    const record: LessonRecord = {
      id: input.id ?? `lsn-${this.counter}`,
      educatorId: input.educatorId,
      subject: input.subject,
      level: input.level,
      durationMinutes: input.durationMinutes,
      price: input.price,
      description: input.description,
      active: input.active ?? true,
    };
    this.lessonsById.set(record.id, record);
    return record;
  }

  findById(lessonId: string): LessonRecord | undefined {
    const lesson = this.lessonsById.get(lessonId);
    if (!lesson || !lesson.active) {
      return undefined;
    }
    return lesson;
  }

  createListing(educatorId: string, input: NewLessonListing): LessonListing {
    const { suggestedPrice, minPrice, maxPrice } = this.getPriceSuggestion(
      input.subject,
      input.level,
    );
    if (input.price < minPrice || input.price > maxPrice) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Price out of range',
        'PRICE_OUT_OF_RANGE',
        `price must be between ${minPrice} and ${maxPrice}`,
      );
    }
    const record = this.registerLesson({ ...input, educatorId });
    return this.toListing(record, suggestedPrice);
  }

  /**
   * US-08 & US-17: Searches active listings and applies `minRating` against
   * the educator's received ratings. Listings have no availability data yet,
   * so there is no time filter.
   */
  searchListings(filters: LessonSearchFilters): LessonListing[] {
    const subject = filters.subject?.toLowerCase();
    const minRating = filters.minRating;
    return [...this.lessonsById.values()]
      .filter((lesson) => {
        if (
          !lesson.active ||
          (subject && lesson.subject.trim().toLowerCase() !== subject) ||
          (filters.level && lesson.level !== filters.level) ||
          (filters.maxPrice && lesson.price > filters.maxPrice)
        ) {
          return false;
        }
        if (minRating !== undefined && minRating > 0) {
          const rating = this.getEducatorRating(lesson.educatorId);
          if (rating === undefined || rating < minRating) {
            return false;
          }
        }
        return true;
      })
      .map((lesson) => {
        const { suggestedPrice } = this.getPriceSuggestion(
          lesson.subject.trim(),
          lesson.level,
        );
        return this.toListing(lesson, suggestedPrice);
      });
  }

  private getEducatorRating(educatorId: string): number | undefined {
    const summary = this.ratingsSummary?.getUserRatingSummary(educatorId);
    if (!summary || summary.ratingCount === 0) {
      return undefined;
    }
    return summary.ratingAverage;
  }

  private toListing(
    record: LessonRecord,
    suggestedPrice: number,
  ): LessonListing {
    const educatorRating = this.getEducatorRating(record.educatorId);
    return {
      id: record.id,
      educatorId: record.educatorId,
      subject: record.subject,
      level: record.level,
      durationMinutes: record.durationMinutes,
      price: record.price,
      description: record.description,
      ...(educatorRating !== undefined ? { educatorRating } : {}),
      suggestedPrice,
      priceIndicator: priceIndicator(record.price, suggestedPrice),
    };
  }

  getPriceSuggestion(subject: string, level: LessonLevel): PriceSuggestion {
    const wanted = subject.toLowerCase();
    const prices = [...this.lessonsById.values()]
      .filter(
        (lesson) =>
          lesson.active &&
          lesson.level === level &&
          lesson.subject.trim().toLowerCase() === wanted,
      )
      .map((lesson) => lesson.price);
    const suggestedPrice = suggestPrice(prices);
    return { subject, level, suggestedPrice, ...priceRange(suggestedPrice) };
  }
}
