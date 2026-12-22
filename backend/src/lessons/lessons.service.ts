import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  InMemoryUsersRepository,
  USERS_REPOSITORY,
  type UsersRepository,
} from '../users/users.repository';
import { ProblemException } from '../common/problem.exception';
import { RatingsSummaryService } from '../ratings/ratings-summary.service';
import {
  availabilityTimeZone,
  isAvailableIn,
  searchWindow,
} from './availability-window';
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
  educatorName?: string;
  educatorRating?: number;
  suggestedPrice: number;
  priceIndicator: PriceIndicator;
};

export interface LessonSearchFilters {
  subject?: string;
  level?: LessonLevel;
  maxPrice?: number;
  minRating?: number;
  /** Only educators available in this time range (the weekly availability, #199). */
  from?: Date;
  to?: Date;
}

/**
 * Modular lesson listing store exposing a clean service interface (ADR-01)
 * so BookingsModule can look up lesson metadata and server-side pricing.
 */
@Injectable()
export class LessonsService {
  private readonly lessonsRepo: LessonsRepository;
  private readonly usersRepo: UsersRepository;

  constructor(
    @Optional()
    private readonly ratingsSummary?: RatingsSummaryService,
    @Optional() @Inject(LESSONS_REPOSITORY) lessonsRepo?: LessonsRepository,
    @Optional() @Inject(USERS_REPOSITORY) usersRepo?: UsersRepository,
  ) {
    this.lessonsRepo = lessonsRepo ?? new InMemoryLessonsRepository();
    this.usersRepo = usersRepo ?? new InMemoryUsersRepository();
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
      await this.getEducatorName(record.educatorId),
    );
  }

  /**
   * US-08 & US-17: Searches active listings and applies `minRating` against
   * the educator's received ratings.
   *
   * US-08 & US-02 (#199): with `from` and/or `to`, only educators whose weekly
   * availability overlaps that time range are kept, so an educator without
   * any availability is not found by a time search.
   */
  async searchListings(filters: LessonSearchFilters): Promise<LessonListing[]> {
    const subject = filters.subject?.toLowerCase();
    const minRating = filters.minRating;
    const matchesSubject = (
      await this.lessonsRepo.listActive({
        level: filters.level,
        // `maxPrice` 0 or missing means no price limit, as before.
        maxPrice: filters.maxPrice ? filters.maxPrice : undefined,
      })
    ).filter(
      (lesson) => !subject || lesson.subject.trim().toLowerCase() === subject,
    );
    const candidates = await this.filterByAvailability(
      matchesSubject,
      filters.from,
      filters.to,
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

    // One display-name lookup per educator, not per listing.
    const names = new Map<string, string | undefined>();
    for (const educatorId of new Set(matches.map((l) => l.educatorId))) {
      names.set(educatorId, await this.getEducatorName(educatorId));
    }

    const listings: LessonListing[] = [];
    for (const lesson of matches) {
      const { suggestedPrice } = await this.getPriceSuggestion(
        lesson.subject.trim(),
        lesson.level,
      );
      listings.push(
        this.toListing(
          lesson,
          suggestedPrice,
          ratings.get(lesson.educatorId),
          names.get(lesson.educatorId),
        ),
      );
    }
    return listings;
  }

  private async filterByAvailability(
    lessons: LessonRecord[],
    from?: Date,
    to?: Date,
  ): Promise<LessonRecord[]> {
    const window = searchWindow(from, to);
    if (!window || lessons.length === 0) {
      return lessons;
    }
    // One availability lookup for all educators, not one per listing.
    const slotsByEducator = await this.usersRepo.listAvailability([
      ...new Set(lessons.map((lesson) => lesson.educatorId)),
    ]);
    const timeZone = availabilityTimeZone();
    return lessons.filter((lesson) =>
      isAvailableIn(
        slotsByEducator.get(lesson.educatorId) ?? [],
        window,
        timeZone,
      ),
    );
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

  private async getEducatorName(
    educatorId: string,
  ): Promise<string | undefined> {
    const user = await this.usersRepo.findById(educatorId);
    const name = user?.displayName.trim();
    return name ? name : undefined;
  }

  private toListing(
    record: LessonRecord,
    suggestedPrice: number,
    educatorRating: number | undefined,
    educatorName: string | undefined,
  ): LessonListing {
    return {
      id: record.id,
      educatorId: record.educatorId,
      ...(educatorName !== undefined ? { educatorName } : {}),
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
