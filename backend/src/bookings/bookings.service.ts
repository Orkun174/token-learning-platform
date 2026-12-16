import { HttpStatus, Injectable } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { WalletService } from '../wallet/wallet.service';
import { Booking, BookingStatus, NewBookingDto } from './bookings.types';
import { meetingLinkProviderFromEnv } from './meeting-link';

const ACTIVE_SLOT_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'PENDING',
  'CONFIRMED',
  'DISPUTED',
]);

const ONE_HOUR_MS = 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * ONE_HOUR_MS;

/**
 * BR-08: a pupil can open a dispute until `disputeDeadline`, which is the
 * lesson end plus DISPUTE_WINDOW_HOURS. After it, the US-12 job pays the
 * educator. The default is 24 hours; a shorter window (for example `0.1`,
 * six minutes) makes the payment visible in a live demo.
 */
export const DEFAULT_DISPUTE_WINDOW_HOURS = 24;

/**
 * BR-12: repeated lessons between the same pupil and educator are limited so
 * tokens cannot be farmed with fake accounts. The SRS does not fix the numbers,
 * so they are configurable; the defaults allow at most 5 non-cancelled bookings
 * per pair whose start times lie within 30 days of each other.
 */
export const DEFAULT_REPEAT_LESSON_LIMIT = 5;
export const DEFAULT_REPEAT_LESSON_WINDOW_DAYS = 30;

function positiveIntFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

function nonNegativeNumberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a number of 0 or more, got "${raw}"`);
  }
  return value;
}

@Injectable()
export class BookingsService {
  private readonly bookingsById = new Map<string, Booking>();
  private readonly locksByBookingId = new Map<string, Promise<unknown>>();
  private counter = 0;
  private readonly repeatLessonLimit = positiveIntFromEnv(
    'REPEAT_LESSON_LIMIT',
    DEFAULT_REPEAT_LESSON_LIMIT,
  );
  private readonly repeatLessonWindowMs =
    positiveIntFromEnv(
      'REPEAT_LESSON_WINDOW_DAYS',
      DEFAULT_REPEAT_LESSON_WINDOW_DAYS,
    ) * TWENTY_FOUR_HOURS_MS;
  private readonly disputeWindowHours = nonNegativeNumberFromEnv(
    'DISPUTE_WINDOW_HOURS',
    DEFAULT_DISPUTE_WINDOW_HOURS,
  );
  private readonly disputeWindowMs = Math.round(
    this.disputeWindowHours * ONE_HOUR_MS,
  );
  private readonly createMeetingLink = meetingLinkProviderFromEnv();

  constructor(
    private readonly lessonsService: LessonsService,
    private readonly walletService: WalletService,
  ) {}

  /**
   * US-09 (T-15, T-16): Request a lesson slot with server-copied tokenCost.
   */
  createBooking(pupilId: string, body: NewBookingDto): Booking {
    if (
      !body ||
      typeof body.lessonId !== 'string' ||
      body.lessonId.trim().length === 0 ||
      typeof body.startsAt !== 'string' ||
      body.startsAt.trim().length === 0
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'lessonId and startsAt are required',
      );
    }

    const startsAtMs = Date.parse(body.startsAt);
    if (Number.isNaN(startsAtMs)) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'startsAt must be a valid ISO-8601 date-time string',
      );
    }

    if (startsAtMs <= Date.now()) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'startsAt must be in the future',
      );
    }

    const lesson = this.lessonsService.findById(body.lessonId.trim());
    if (!lesson) {
      throw new ProblemException(
        HttpStatus.NOT_FOUND,
        'Not found',
        'NOT_FOUND',
        `Lesson ${body.lessonId} was not found`,
      );
    }

    if (lesson.educatorId === pupilId) {
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        'Self-booking is not allowed',
        'SELF_BOOKING_NOT_ALLOWED',
        'An educator cannot book their own lesson',
      );
    }

    if (this.hasReachedRepeatLimit(pupilId, lesson.educatorId, startsAtMs)) {
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        'Repeated lesson limit reached',
        'REPEAT_LIMIT_REACHED',
        `At most ${this.repeatLessonLimit} lesson(s) with the same educator are allowed within ${this.repeatLessonWindowMs / TWENTY_FOUR_HOURS_MS} days`,
      );
    }

    const endsAtMs = startsAtMs + lesson.durationMinutes * 60 * 1000;
    if (this.hasActiveSlotConflict(lesson.educatorId, startsAtMs, endsAtMs)) {
      throw new ProblemException(
        HttpStatus.CONFLICT,
        'Slot unavailable',
        'SLOT_UNAVAILABLE',
        'The educator already has an active booking for this time slot',
      );
    }

    const balance = this.walletService.getBalance(pupilId);
    if (balance.tokenBalance < lesson.price) {
      throw new ProblemException(
        HttpStatus.CONFLICT,
        'Insufficient tokens',
        'INSUFFICIENT_TOKENS',
        'Available token balance is lower than the lesson price',
      );
    }

    this.counter += 1;
    const booking: Booking = {
      id: `bkg-${this.counter}`,
      lessonId: lesson.id,
      pupilId,
      educatorId: lesson.educatorId,
      startsAt: new Date(startsAtMs).toISOString(),
      endsAt: new Date(endsAtMs).toISOString(),
      tokenCost: lesson.price,
      status: 'PENDING',
      meetingLink: null,
      disputeDeadline: null,
    };

    this.bookingsById.set(booking.id, booking);
    return { ...booking };
  }

  /**
   * Lists bookings where the signed-in user is either the pupil or the educator,
   * optionally filtered by status, ordered by start time descending (#216).
   */
  listBookings(userId: string, status?: BookingStatus): Booking[] {
    const matches: Booking[] = [];
    for (const booking of this.bookingsById.values()) {
      if (booking.pupilId !== userId && booking.educatorId !== userId) {
        continue;
      }
      if (status !== undefined && booking.status !== status) {
        continue;
      }
      matches.push({ ...booking });
    }

    matches.sort((a, b) => {
      const startDiff = Date.parse(b.startsAt) - Date.parse(a.startsAt);
      if (startDiff !== 0) {
        return startDiff;
      }
      return b.id.localeCompare(a.id);
    });

    return matches;
  }

  getBooking(userId: string, bookingId: string): Booking {
    const booking = this.bookingsById.get(bookingId);
    if (!booking) {
      throw new ProblemException(
        HttpStatus.NOT_FOUND,
        'Not found',
        'NOT_FOUND',
        `Booking ${bookingId} was not found`,
      );
    }

    if (booking.pupilId !== userId && booking.educatorId !== userId) {
      throw new ProblemException(
        HttpStatus.FORBIDDEN,
        'Forbidden',
        'FORBIDDEN',
        'Only booking participants can view this booking',
      );
    }

    return { ...booking };
  }

  /**
   * US-11 (T-21, T-22, FR-19): Cancel a booking as one of its participants.
   * - `PENDING`: becomes `CANCELLED`; no tokens are held yet, so no ledger entry.
   * - `CONFIRMED`: becomes `CANCELLED` and one ESCROW_REFUND returns the held
   *   tokens to the pupil, as one unit. Only allowed before the lesson starts;
   *   afterwards the pupil opens a dispute (US-13) instead, so a taken lesson
   *   cannot be refunded by cancelling it.
   * - Any other status (e.g. `COMPLETED`): 409 `INVALID_STATUS_TRANSITION`.
   * Serialized per bookingId, like confirmation, so a cancel cannot race a
   * confirmation or the US-12 completion job.
   */
  cancelBooking(
    userId: string,
    bookingId: string,
    now: Date = new Date(),
  ): Promise<Booking> {
    return this.withBookingLock(bookingId, () => {
      const booking = this.bookingsById.get(bookingId);
      if (!booking) {
        throw new ProblemException(
          HttpStatus.NOT_FOUND,
          'Not found',
          'NOT_FOUND',
          `Booking ${bookingId} was not found`,
        );
      }

      if (booking.pupilId !== userId && booking.educatorId !== userId) {
        throw new ProblemException(
          HttpStatus.FORBIDDEN,
          'Forbidden',
          'FORBIDDEN',
          'Only booking participants can cancel this booking',
        );
      }

      if (booking.status === 'CONFIRMED') {
        if (now.getTime() >= Date.parse(booking.startsAt)) {
          throw new ProblemException(
            HttpStatus.CONFLICT,
            'Invalid status transition',
            'INVALID_STATUS_TRANSITION',
            'The lesson has already started; open a dispute instead of cancelling',
          );
        }
        // Atomic unit: if the refund throws, the booking stays CONFIRMED.
        this.walletService.refundEscrow(
          booking.pupilId,
          booking.id,
          booking.tokenCost,
        );
      } else if (booking.status !== 'PENDING') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Invalid status transition',
          'INVALID_STATUS_TRANSITION',
          `Cannot cancel booking in status ${booking.status}`,
        );
      }

      const cancelled: Booking = {
        ...booking,
        status: 'CANCELLED',
        meetingLink: null,
      };
      this.bookingsById.set(booking.id, cancelled);
      return { ...cancelled };
    });
  }

  /**
   * US-10 (T-17, T-18): Confirm a pending booking and write ESCROW_HOLD atomically.
   * Serialized per bookingId so concurrent confirmations cannot double-confirm.
   * With the in-memory store the body runs synchronously, so the lock only
   * matters once the store becomes asynchronous (PostgreSQL, ADR-03); there it
   * must be backed by `SELECT ... FOR UPDATE` on the booking row.
   */
  confirmBooking(educatorId: string, bookingId: string): Promise<Booking> {
    return this.withBookingLock(bookingId, () => {
      const booking = this.bookingsById.get(bookingId);
      if (!booking) {
        throw new ProblemException(
          HttpStatus.NOT_FOUND,
          'Not found',
          'NOT_FOUND',
          `Booking ${bookingId} was not found`,
        );
      }

      if (booking.educatorId !== educatorId) {
        throw new ProblemException(
          HttpStatus.FORBIDDEN,
          'Forbidden',
          'FORBIDDEN',
          'Only the educator of this lesson can confirm the booking',
        );
      }

      if (booking.status !== 'PENDING') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Invalid status transition',
          'INVALID_STATUS_TRANSITION',
          `Cannot confirm booking in status ${booking.status}`,
        );
      }

      // Atomic unit: if holdEscrow throws (e.g. insufficient tokens), booking stays PENDING.
      this.walletService.holdEscrow(
        booking.pupilId,
        booking.id,
        booking.tokenCost,
      );

      const disputeDeadline = new Date(
        Date.parse(booking.endsAt) + this.disputeWindowMs,
      ).toISOString();

      const confirmed: Booking = {
        ...booking,
        status: 'CONFIRMED',
        meetingLink: this.createMeetingLink(),
        disputeDeadline,
      };
      this.bookingsById.set(booking.id, confirmed);
      return { ...confirmed };
    });
  }

  /**
   * US-13 (T-23, T-24, BR-08, BR-13): Transitions a CONFIRMED booking to DISPUTED
   * when requested by its pupil at or before `disputeDeadline`. Runs under the same
   * per-booking lock as `completeDueBookings`, so a dispute and automatic completion
   * can never both succeed; tokens remain held until an administrator resolves it.
   */
  markDisputed(
    pupilId: string,
    bookingId: string,
    now: Date = new Date(),
  ): Promise<Booking> {
    return this.withBookingLock(bookingId, () => {
      const booking = this.bookingsById.get(bookingId);
      if (!booking) {
        throw new ProblemException(
          HttpStatus.NOT_FOUND,
          'Not found',
          'NOT_FOUND',
          `Booking ${bookingId} was not found`,
        );
      }

      if (booking.pupilId !== pupilId) {
        throw new ProblemException(
          HttpStatus.FORBIDDEN,
          'Forbidden',
          'FORBIDDEN',
          'Only the pupil of this booking can open a dispute',
        );
      }

      if (booking.status === 'DISPUTED') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Dispute already exists',
          'DISPUTE_ALREADY_EXISTS',
          'A dispute has already been opened for this booking',
        );
      }

      if (booking.status === 'COMPLETED') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Dispute window closed',
          'DISPUTE_WINDOW_CLOSED',
          'The lesson has already been completed',
        );
      }

      if (booking.status !== 'CONFIRMED') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Invalid status transition',
          'INVALID_STATUS_TRANSITION',
          `Cannot open a dispute for booking in status ${booking.status}`,
        );
      }

      if (now.getTime() < Date.parse(booking.startsAt)) {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Invalid status transition',
          'INVALID_STATUS_TRANSITION',
          'Cannot open a dispute before the lesson has started',
        );
      }

      if (
        booking.disputeDeadline === null ||
        now.getTime() > Date.parse(booking.disputeDeadline)
      ) {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Dispute window closed',
          'DISPUTE_WINDOW_CLOSED',
          `The ${this.disputeWindowHours}-hour dispute window has closed`,
        );
      }

      const disputed: Booking = { ...booking, status: 'DISPUTED' };
      this.bookingsById.set(booking.id, disputed);
      return { ...disputed };
    });
  }

  /**
   * US-14 (T-31, FR-21): Resolves a DISPUTED booking via a compensating escrow
   * ledger entry and updates the booking status atomically under the booking lock:
   * - `RESOLVED_RELEASE` -> `ESCROW_RELEASE` to educator, booking `COMPLETED`
   * - `RESOLVED_REFUND`  -> `ESCROW_REFUND` to pupil, booking `CANCELLED`
   * - `NO_SHOW`          -> `ESCROW_REFUND` to pupil, booking `NO_SHOW`
   */
  resolveDisputedBooking(
    bookingId: string,
    decision: 'RESOLVED_REFUND' | 'RESOLVED_RELEASE' | 'NO_SHOW',
  ): Promise<Booking> {
    return this.withBookingLock(bookingId, () => {
      const booking = this.bookingsById.get(bookingId);
      if (!booking) {
        throw new ProblemException(
          HttpStatus.NOT_FOUND,
          'Not found',
          'NOT_FOUND',
          `Booking ${bookingId} was not found`,
        );
      }

      if (booking.status !== 'DISPUTED') {
        throw new ProblemException(
          HttpStatus.CONFLICT,
          'Dispute already resolved',
          'DISPUTE_ALREADY_RESOLVED',
          `Booking ${bookingId} is not in DISPUTED status`,
        );
      }

      let nextStatus: BookingStatus;
      if (decision === 'RESOLVED_RELEASE') {
        this.walletService.releaseEscrow(
          booking.pupilId,
          booking.educatorId,
          booking.id,
          booking.tokenCost,
        );
        nextStatus = 'COMPLETED';
      } else {
        this.walletService.refundEscrow(
          booking.pupilId,
          booking.id,
          booking.tokenCost,
        );
        nextStatus = decision === 'NO_SHOW' ? 'NO_SHOW' : 'CANCELLED';
      }

      const resolved: Booking = {
        ...booking,
        status: nextStatus,
        meetingLink: null,
      };
      this.bookingsById.set(booking.id, resolved);
      return { ...resolved };
    });
  }

  /**
   * US-12 (T-19, T-20): Complete every CONFIRMED booking whose dispute window
   * (`disputeDeadline` = endsAt + 24 h) has passed without a dispute, and pay
   * the educator with one ESCROW_RELEASE. Disputed, cancelled and pending
   * bookings are left alone.
   *
   * Safe to run repeatedly and in parallel: each booking is completed under
   * its lock and the status is checked again inside it, and the ledger key
   * `release:{bookingId}` stops a second payment. With PostgreSQL the
   * selection becomes `SELECT ... FOR UPDATE SKIP LOCKED` (ADR-03).
   *
   * Returns the bookings completed by this run; a booking that fails is
   * skipped and reported in `failed` so the others still complete.
   */
  async completeDueBookings(now: Date = new Date()): Promise<{
    completed: Booking[];
    failed: Array<{ bookingId: string; error: unknown }>;
  }> {
    const nowMs = now.getTime();
    const dueIds = [...this.bookingsById.values()]
      .filter((booking) => this.isDueForCompletion(booking, nowMs))
      .map((booking) => booking.id);

    const completed: Booking[] = [];
    const failed: Array<{ bookingId: string; error: unknown }> = [];

    for (const bookingId of dueIds) {
      try {
        const result = await this.withBookingLock(bookingId, () => {
          const booking = this.bookingsById.get(bookingId);
          // Re-check under the lock: a dispute or another run may have won.
          if (!booking || !this.isDueForCompletion(booking, nowMs)) {
            return null;
          }

          // Atomic unit: if the release throws, the booking stays CONFIRMED
          // and the next run tries again.
          this.walletService.releaseEscrow(
            booking.pupilId,
            booking.educatorId,
            booking.id,
            booking.tokenCost,
          );

          const done: Booking = { ...booking, status: 'COMPLETED' };
          this.bookingsById.set(booking.id, done);
          return { ...done };
        });
        if (result) {
          completed.push(result);
        }
      } catch (error) {
        failed.push({ bookingId, error });
      }
    }

    return { completed, failed };
  }

  private isDueForCompletion(booking: Booking, nowMs: number): boolean {
    return (
      booking.status === 'CONFIRMED' &&
      booking.disputeDeadline !== null &&
      Date.parse(booking.disputeDeadline) <= nowMs
    );
  }

  private hasReachedRepeatLimit(
    pupilId: string,
    educatorId: string,
    startsAtMs: number,
  ): boolean {
    let count = 0;
    for (const existing of this.bookingsById.values()) {
      if (
        existing.pupilId !== pupilId ||
        existing.educatorId !== educatorId ||
        existing.status === 'CANCELLED'
      ) {
        continue;
      }
      const distance = Math.abs(Date.parse(existing.startsAt) - startsAtMs);
      if (distance < this.repeatLessonWindowMs) {
        count += 1;
      }
    }
    return count >= this.repeatLessonLimit;
  }

  private hasActiveSlotConflict(
    educatorId: string,
    startsAtMs: number,
    endsAtMs: number,
  ): boolean {
    for (const existing of this.bookingsById.values()) {
      if (
        existing.educatorId !== educatorId ||
        !ACTIVE_SLOT_STATUSES.has(existing.status)
      ) {
        continue;
      }
      const existingStart = Date.parse(existing.startsAt);
      const existingEnd = Date.parse(existing.endsAt);
      if (startsAtMs < existingEnd && endsAtMs > existingStart) {
        return true;
      }
    }
    return false;
  }

  private withBookingLock<T>(
    bookingId: string,
    fn: () => T | Promise<T>,
  ): Promise<T> {
    const previous = this.locksByBookingId.get(bookingId) ?? Promise.resolve();
    const next = previous.then(
      () => fn(),
      () => fn(),
    );
    const cleanup = next
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        if (this.locksByBookingId.get(bookingId) === cleanup) {
          this.locksByBookingId.delete(bookingId);
        }
      });
    this.locksByBookingId.set(bookingId, cleanup);
    return next;
  }
}
