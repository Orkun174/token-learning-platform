import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from './lessons.service';
import type {
  LessonLevel,
  LessonListing,
  NewLessonListing,
} from './lessons.service';
import type { PriceSuggestion } from './pricing';

const LEVELS: LessonLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

@Controller('lessons')
@UseGuards(BearerAuthGuard)
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Get()
  async searchLessons(
    @Query() query: Record<string, unknown> = {},
  ): Promise<LessonListing[]> {
    const subject = this.optionalText(query.subject, 'subject');
    const level = this.optionalText(query.level, 'level');
    if (level !== undefined && !LEVELS.includes(level as LessonLevel)) {
      throw this.badRequest('level must be BEGINNER, INTERMEDIATE or ADVANCED');
    }
    const maxPrice = this.optionalNumber(query.maxPrice, 'maxPrice');
    if (
      maxPrice !== undefined &&
      !this.isIntegerBetween(maxPrice, 1, Number.MAX_SAFE_INTEGER)
    ) {
      throw this.badRequest('maxPrice must be a positive integer');
    }
    const minRating = this.optionalNumber(query.minRating, 'minRating');
    if (minRating !== undefined && (minRating < 0 || minRating > 5)) {
      throw this.badRequest('minRating must be from 0 to 5');
    }
    const from = this.optionalDate(query.from, 'from');
    const to = this.optionalDate(query.to, 'to');
    if (from && to && from > to) {
      throw this.badRequest('from must not be later than to');
    }

    return await this.lessonsService.searchListings({
      subject,
      level: level as LessonLevel | undefined,
      maxPrice,
      minRating,
      from,
      to,
    });
  }

  @Post()
  async createLesson(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: Record<string, unknown>,
  ): Promise<LessonListing> {
    return await this.lessonsService.createListing(
      user.userId,
      this.parseListing(body ?? {}),
    );
  }

  @Get('price-suggestion')
  async getPriceSuggestion(
    @Query('subject') subject?: string,
    @Query('level') level?: string,
  ): Promise<PriceSuggestion> {
    if (typeof subject !== 'string' || subject.trim() === '') {
      throw this.badRequest('subject is required');
    }
    if (!LEVELS.includes(level as LessonLevel)) {
      throw this.badRequest('level must be BEGINNER, INTERMEDIATE or ADVANCED');
    }
    return await this.lessonsService.getPriceSuggestion(
      subject.trim(),
      level as LessonLevel,
    );
  }

  private parseListing(body: Record<string, unknown>): NewLessonListing {
    const { subject, level, durationMinutes, price, description } = body;
    if (typeof subject !== 'string' || subject.trim() === '') {
      throw this.badRequest('subject is required');
    }
    if (!LEVELS.includes(level as LessonLevel)) {
      throw this.badRequest('level must be BEGINNER, INTERMEDIATE or ADVANCED');
    }
    if (!this.isIntegerBetween(durationMinutes, 15, 180)) {
      throw this.badRequest(
        'durationMinutes must be an integer from 15 to 180',
      );
    }
    if (!this.isIntegerBetween(price, 1, Number.MAX_SAFE_INTEGER)) {
      throw this.badRequest('price must be a positive integer');
    }
    if (description !== undefined && typeof description !== 'string') {
      throw this.badRequest('description must be a string');
    }
    return {
      subject: subject.trim(),
      level: level as LessonLevel,
      durationMinutes,
      price,
      description,
    };
  }

  private optionalText(value: unknown, name: string): string | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value !== 'string') {
      throw this.badRequest(`${name} must be given once`);
    }
    return value.trim() || undefined;
  }

  private optionalNumber(value: unknown, name: string): number | undefined {
    const text = this.optionalText(value, name);
    if (text === undefined) {
      return undefined;
    }
    const parsed = Number(text);
    if (!Number.isFinite(parsed)) {
      throw this.badRequest(`${name} must be a number`);
    }
    return parsed;
  }

  private optionalDate(value: unknown, name: string): Date | undefined {
    const text = this.optionalText(value, name);
    if (text === undefined) {
      return undefined;
    }
    const pattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
    const date = new Date(text);
    if (!pattern.test(text) || Number.isNaN(date.getTime())) {
      throw this.badRequest(`${name} must be a date-time`);
    }
    return date;
  }

  private isIntegerBetween(
    value: unknown,
    min: number,
    max: number,
  ): value is number {
    return (
      Number.isInteger(value) &&
      (value as number) >= min &&
      (value as number) <= max
    );
  }

  private badRequest(detail: string): ProblemException {
    return new ProblemException(
      HttpStatus.BAD_REQUEST,
      'Invalid request',
      'VALIDATION_ERROR',
      detail,
    );
  }
}
