import { Module } from '@nestjs/common';
import { BookingsModule } from './bookings/bookings.module';
import { lessonCompletionSchedulerProvider } from './bookings/lesson-completion.scheduler';
import { CommonAuthModule } from './common/auth/common-auth.module';
import { DatabaseModule } from './database/database.module';

/**
 * Scheduled jobs of the worker process (ADR-05). The 24-hour lesson
 * completion (US-12) reads bookings and writes the ledger in PostgreSQL;
 * without `DATABASE_URL` the API runs it instead.
 */
@Module({
  // CommonAuthModule: the feature modules' controller guards need it.
  imports: [DatabaseModule, CommonAuthModule, BookingsModule],
  providers: [lessonCompletionSchedulerProvider('worker')],
})
export class WorkerModule {}
