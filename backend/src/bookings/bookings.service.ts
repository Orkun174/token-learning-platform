import { HttpStatus, Injectable } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { WalletService } from '../wallet/wallet.service';
import { Booking, BookingStatus, NewBookingDto } from './bookings.types';

const ACTIVE_SLOT_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'PENDING',
  'CONFIRMED',
  'DISPUTED',
]);

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class BookingsService {
  private readonly bookingsById = new Map<string, Booking>();
  private readonly locksByBookingId = new Map<string, Promise<unknown>>();
  private counter = 0;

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
   * US-10 (T-17, T-18): Confirm a pending booking and write ESCROW_HOLD atomically.
   * Serialized per bookingId so concurrent confirmations cannot double-confirm.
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
        Date.parse(booking.endsAt) + TWENTY_FOUR_HOURS_MS,
      ).toISOString();

      const confirmed: Booking = {
        ...booking,
        status: 'CONFIRMED',
        meetingLink: `https://meet.tokenlearning.local/${booking.id}`,
        disputeDeadline,
      };
      this.bookingsById.set(booking.id, confirmed);
      return { ...confirmed };
    });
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
