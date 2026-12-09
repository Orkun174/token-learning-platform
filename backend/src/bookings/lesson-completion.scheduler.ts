import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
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

/**
 * US-12 (T-19): runs `BookingsService.completeDueBookings` on a fixed interval.
 *
 * The job runs inside the API process because bookings and the ledger are
 * still kept in memory; a separate worker process could not see them. Once
 * they move to PostgreSQL (ADR-03), this scheduler moves to WorkerModule
 * unchanged and the API stops running it.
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
  ) {}

  onApplicationBootstrap(): void {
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
