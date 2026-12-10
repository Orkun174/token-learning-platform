import { Module } from '@nestjs/common';

/**
 * Scheduled jobs are added here as their user stories are implemented.
 * LessonCompletionScheduler (US-12) moves here once bookings and the ledger
 * are stored in PostgreSQL; until then it runs inside the API process.
 */
@Module({})
export class WorkerModule {}
