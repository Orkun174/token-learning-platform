import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { persistenceMode } from '../database/persistence';
import { BookingsService } from './bookings.service';

/** Default of `AUTO_COMPLETE_INTERVAL_SECONDS`. */
export const DEFAULT_AUTO_COMPLETE_INTERVAL_SECONDS = 60;

/**
 * Reads `AUTO_COMPLETE_INTERVAL_SECONDS`: how often the job looks for lessons
 * to complete. `0` turns the job off.
 */
export function readAutoCompleteIntervalSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env.AUTO_COMPLETE_INTERVAL_SECONDS?.trim();
  if (!raw) {
    return DEFAULT_AUTO_COMPLETE_INTERVAL_SECONDS;
  }
  const seconds = Number(raw);
  if (!Number.isInteger(seconds) || seconds < 0) {
    throw new Error(
      `AUTO_COMPLETE_INTERVAL_SECONDS must be a non-negative integer, got "${raw}"`,
    );
  }
  return seconds;
}

export type ProcessRole = 'api' | 'worker';

/**
 * Which process runs the job (ADR-05). With PostgreSQL the worker runs it and
 * the API does not; with in-memory storage only the API can see the bookings,
 * so the API runs it. Returns why the job does not run here, or undefined.
 */
export function lessonCompletionSkipReason(
  role: ProcessRole,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const mode = persistenceMode(env);
  if (role === 'api' && mode === 'postgres') {
    return 'Lesson auto-completion runs in the worker process';
  }
  if (role === 'worker' && mode === 'memory') {
    return 'Lesson auto-completion runs in the API process while data is kept in memory';
  }
  return undefined;
}

/**
 * US-12 (T-19): runs `BookingsService.completeDueBookings` on a fixed interval.
 *
 * With PostgreSQL the worker process runs the job and the API only offers
 * `runOnce` to tests; see `lessonCompletionSkipReason`.
 */
@Injectable()
export class LessonCompletionScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(LessonCompletionScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly bookingsService: BookingsService,
    private readonly intervalSeconds: number = readAutoCompleteIntervalSeconds(),
    private readonly skipReason?: string,
  ) {}

  onApplicationBootstrap(): void {
    if (this.skipReason) {
      this.logger.log(this.skipReason);
      return;
    }
    if (this.intervalSeconds === 0) {
      this.logger.log('Lesson auto-completion is turned off');
      return;
    }
    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.intervalSeconds * 1000);
    // Do not keep the process alive just for this timer.
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** One pass of the job; skipped while the previous pass is still running. */
  async runOnce(now: Date = new Date()): Promise<number> {
    if (this.running) {
      return 0;
    }
    this.running = true;
    try {
      const { completed, failed } =
        await this.bookingsService.completeDueBookings(now);
      if (completed.length > 0) {
        this.logger.log(
          `Completed ${completed.length} lesson(s): ${completed.map((b) => b.id).join(', ')}`,
        );
      }
      for (const { bookingId, error } of failed) {
        this.logger.error(
          `Could not complete booking ${bookingId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return completed.length;
    } catch (error) {
      this.logger.error(
        `Lesson auto-completion failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }
}

/**
 * Registers the scheduler for the API (`AppModule`) or the worker
 * (`WorkerModule`); the factory decides whether it starts its timer.
 */
export function lessonCompletionSchedulerProvider(role: ProcessRole) {
  return {
    provide: LessonCompletionScheduler,
    useFactory: (bookingsService: BookingsService) =>
      new LessonCompletionScheduler(
        bookingsService,
        readAutoCompleteIntervalSeconds(),
        lessonCompletionSkipReason(role),
      ),
    inject: [BookingsService],
  };
}
