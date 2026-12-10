import { HttpStatus, Injectable } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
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
   * US-08. Listings have no availability or rating data yet, so there is no
   * time filter, and a minimum rating above 0 matches no listing.
   */
  searchListings(filters: LessonSearchFilters): LessonListing[] {
    const subject = filters.subject?.toLowerCase();
    return [...this.lessonsById.values()]
      .filter(
        (lesson) =>
          lesson.active &&
          (!subject || lesson.subject.trim().toLowerCase() === subject) &&
          (!filters.level || lesson.level === filters.level) &&
          (!filters.maxPrice || lesson.price <= filters.maxPrice) &&
          !filters.minRating,
      )
      .map((lesson) => {
        const { suggestedPrice } = this.getPriceSuggestion(
          lesson.subject.trim(),
          lesson.level,
        );
        return this.toListing(lesson, suggestedPrice);
      });
  }

  private toListing(
    record: LessonRecord,
    suggestedPrice: number,
  ): LessonListing {
    return {
      id: record.id,
      educatorId: record.educatorId,
      subject: record.subject,
      level: record.level,
      durationMinutes: record.durationMinutes,
      price: record.price,
      description: record.description,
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
