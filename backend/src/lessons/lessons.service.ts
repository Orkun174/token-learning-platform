import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { RatingsSummaryService } from '../ratings/ratings-summary.service';
import {
  InMemoryLessonsRepository,
  LESSONS_REPOSITORY,
  type LessonsRepository,
} from './lessons.repository';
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
  private readonly lessonsRepo: LessonsRepository;

  constructor(
    @Optional()
    private readonly ratingsSummary?: RatingsSummaryService,
    @Optional() @Inject(LESSONS_REPOSITORY) lessonsRepo?: LessonsRepository,
  ) {
    this.lessonsRepo = lessonsRepo ?? new InMemoryLessonsRepository();
  }

  registerLesson(input: CreateLessonInput): Promise<LessonRecord> {
    return this.lessonsRepo.create(input);
  }

  async findById(lessonId: string): Promise<LessonRecord | undefined> {
    const lesson = await this.lessonsRepo.findById(lessonId);
    if (!lesson || !lesson.active) {
      return undefined;
    }
    return lesson;
  }

  async createListing(
    educatorId: string,
    input: NewLessonListing,
  ): Promise<LessonListing> {
    const { suggestedPrice, minPrice, maxPrice } =
      await this.getPriceSuggestion(input.subject, input.level);
    if (input.price < minPrice || input.price > maxPrice) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Price out of range',
        'PRICE_OUT_OF_RANGE',
        `price must be between ${minPrice} and ${maxPrice}`,
      );
    }
    const record = await this.registerLesson({ ...input, educatorId });
    return this.toListing(
      record,
      suggestedPrice,
      await this.getEducatorRating(record.educatorId),
    );
  }

  /**
   * US-08 & US-17: Searches active listings and applies `minRating` against
   * the educator's received ratings. Listings have no availability data yet,
   * so there is no time filter.
   */
  async searchListings(filters: LessonSearchFilters): Promise<LessonListing[]> {
    const subject = filters.subject?.toLowerCase();
    const minRating = filters.minRating;
    const candidates = (
      await this.lessonsRepo.listActive({
        level: filters.level,
        // `maxPrice` 0 or missing means no price limit, as before.
        maxPrice: filters.maxPrice ? filters.maxPrice : undefined,
      })
    ).filter(
      (lesson) => !subject || lesson.subject.trim().toLowerCase() === subject,
    );

    // One rating lookup per educator, not per listing.
    const ratings = new Map<string, number | undefined>();
    for (const educatorId of new Set(candidates.map((l) => l.educatorId))) {
      ratings.set(educatorId, await this.getEducatorRating(educatorId));
    }

    const matches = candidates.filter((lesson) => {
      if (minRating === undefined || minRating <= 0) {
        return true;
      }
      const rating = ratings.get(lesson.educatorId);
      return rating !== undefined && rating >= minRating;
    });

    const listings: LessonListing[] = [];
    for (const lesson of matches) {
      const { suggestedPrice } = await this.getPriceSuggestion(
        lesson.subject.trim(),
        lesson.level,
      );
      listings.push(
        this.toListing(lesson, suggestedPrice, ratings.get(lesson.educatorId)),
      );
    }
    return listings;
  }

  private async getEducatorRating(
    educatorId: string,
  ): Promise<number | undefined> {
    const summary = await this.ratingsSummary?.getUserRatingSummary(educatorId);
    if (!summary || summary.ratingCount === 0) {
      return undefined;
    }
    return summary.ratingAverage;
  }

  private toListing(
    record: LessonRecord,
    suggestedPrice: number,
    educatorRating: number | undefined,
  ): LessonListing {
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

  async getPriceSuggestion(
    subject: string,
    level: LessonLevel,
  ): Promise<PriceSuggestion> {
    const wanted = subject.toLowerCase();
    const prices = (await this.lessonsRepo.listActive({ level }))
      .filter((lesson) => lesson.subject.trim().toLowerCase() === wanted)
      .map((lesson) => lesson.price);
    const suggestedPrice = suggestPrice(prices);
    return { subject, level, suggestedPrice, ...priceRange(suggestedPrice) };
  }
}
