import { Injectable } from '@nestjs/common';
import { PriceSuggestion, priceRange, suggestPrice } from './pricing';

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
