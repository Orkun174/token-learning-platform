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

  @Post()
  createLesson(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: Record<string, unknown>,
  ): LessonListing {
    return this.lessonsService.createListing(
      user.userId,
      this.parseListing(body ?? {}),
    );
  }

  @Get('price-suggestion')
  getPriceSuggestion(
    @Query('subject') subject?: string,
    @Query('level') level?: string,
  ): PriceSuggestion {
    if (typeof subject !== 'string' || subject.trim() === '') {
      throw this.badRequest('subject is required');
    }
    if (!LEVELS.includes(level as LessonLevel)) {
      throw this.badRequest('level must be BEGINNER, INTERMEDIATE or ADVANCED');
    }
    return this.lessonsService.getPriceSuggestion(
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
