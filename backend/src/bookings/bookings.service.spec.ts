import { HttpStatus } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { BookingsService } from './bookings.service';

describe('BookingsService (US-09 & US-10)', () => {
  let lessonsService: LessonsService;
  let walletService: WalletService;
  let bookingsService: BookingsService;

  const educatorId = 'edu-1';
  const pupilId = 'pupil-1';
  const otherPupilId = 'pupil-2';
  const slotStart = '2026-12-20T10:00:00.000Z';

  beforeEach(() => {
    lessonsService = new LessonsService();
    walletService = new WalletService(new LedgerStore());
    bookingsService = new BookingsService(lessonsService, walletService);

    lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId,
      subject: 'Linear Algebra',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 8,
    });

    walletService.grantWelcomeBalance(pupilId, 10);
    walletService.grantWelcomeBalance(otherPupilId, 10);
  });

  it('creates a PENDING booking with tokenCost copied from the lesson listing (US-09 / T-15)', () => {
    const booking = bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    expect(booking).toMatchObject({
      lessonId: 'lsn-1',
      pupilId,
      educatorId,
      startsAt: slotStart,
      endsAt: '2026-12-20T11:00:00.000Z',
      tokenCost: 8,
      status: 'PENDING',
      meetingLink: null,
      disputeDeadline: null,
    });
    // Tokens are checked on booking creation, not held until confirmation.
    expect(walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('rejects self-booking with 403 SELF_BOOKING_NOT_ALLOWED (US-09 / T-16)', () => {
    walletService.grantWelcomeBalance(educatorId, 20);
    try {
      bookingsService.createBooking(educatorId, {
        lessonId: 'lsn-1',
        startsAt: slotStart,
      });
      fail('Expected ProblemException');
    } catch (err) {
      expect((err as ProblemException).problem).toMatchObject({
        status: HttpStatus.FORBIDDEN,
        code: 'SELF_BOOKING_NOT_ALLOWED',
      });
    }
  });

  it('rejects taken or overlapping slots with 409 SLOT_UNAVAILABLE (US-09 / T-16)', () => {
    bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    try {
      bookingsService.createBooking(otherPupilId, {
        lessonId: 'lsn-1',
        startsAt: '2026-12-20T10:30:00.000Z',
      });
      fail('Expected ProblemException');
    } catch (err) {
      expect((err as ProblemException).problem).toMatchObject({
        status: HttpStatus.CONFLICT,
        code: 'SLOT_UNAVAILABLE',
      });
    }
  });

  it('rejects low balance with 409 INSUFFICIENT_TOKENS (US-09 / T-16)', () => {
    lessonsService.registerLesson({
      id: 'lsn-expensive',
      educatorId,
      subject: 'Compilers',
      level: 'ADVANCED',
      durationMinutes: 60,
      price: 15,
    });

    try {
      bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-expensive',
        startsAt: slotStart,
      });
      fail('Expected ProblemException');
    } catch (err) {
      expect((err as ProblemException).problem).toMatchObject({
        status: HttpStatus.CONFLICT,
        code: 'INSUFFICIENT_TOKENS',
      });
    }
  });

  it('confirms a pending booking and writes ESCROW_HOLD atomically (US-10 / T-17)', async () => {
    const booking = bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    const confirmed = await bookingsService.confirmBooking(
      educatorId,
      booking.id,
    );
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.meetingLink).toBeTruthy();
    expect(confirmed.disputeDeadline).toBe('2026-12-21T11:00:00.000Z');

    expect(walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 2,
      heldTokens: 8,
    });

    const history = walletService.listTransactions(pupilId);
    expect(history[0]).toMatchObject({
      type: 'ESCROW_HOLD',
      amount: -8,
      bookingId: booking.id,
    });
  });

  it('rejects confirming a non-pending booking with 409 INVALID_STATUS_TRANSITION (US-10 / T-18)', async () => {
    const booking = bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });
    await bookingsService.confirmBooking(educatorId, booking.id);

    await expect(
      bookingsService.confirmBooking(educatorId, booking.id),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    });
  });

  it('handles concurrent confirmations so only one succeeds and escrow is held once (US-10 / T-18)', async () => {
    const booking = bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    const results = await Promise.allSettled([
      bookingsService.confirmBooking(educatorId, booking.id),
      bookingsService.confirmBooking(educatorId, booking.id),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0].reason as ProblemException).problem).toMatchObject({
      status: HttpStatus.CONFLICT,
      code: 'INVALID_STATUS_TRANSITION',
    });

    expect(walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 2,
      heldTokens: 8,
    });
  });

  it('rejects confirmation by a non-educator with 403 FORBIDDEN', async () => {
    const booking = bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    await expect(
      bookingsService.confirmBooking(pupilId, booking.id),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
      },
    });
  });
});
