import { Controller, Get, HttpStatus, Query, UseGuards } from '@nestjs/common';
import { BearerAuthGuard } from '../common/auth/bearer-auth.guard';
import { ProblemException } from '../common/problem.exception';
import { LessonLevel, LessonsService } from './lessons.service';
import type { PriceSuggestion } from './pricing';

const LEVELS: LessonLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

@Controller('lessons')
@UseGuards(BearerAuthGuard)
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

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

  private badRequest(detail: string): ProblemException {
    return new ProblemException(
      HttpStatus.BAD_REQUEST,
      'Invalid request',
      'VALIDATION_ERROR',
      detail,
    );
  }
}
