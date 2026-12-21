import { HttpStatus } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import {
  BookingsService,
  DEFAULT_REPEAT_LESSON_LIMIT,
} from './bookings.service';
import type { NewBookingDto } from './bookings.types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Asserts that `fn` throws a ProblemException whose body contains `problem`. */
async function expectProblem(
  fn: () => unknown,
  problem: Record<string, unknown>,
): Promise<void> {
  let thrown: unknown;
  try {
    await fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(ProblemException);
  expect((thrown as ProblemException).problem).toMatchObject(problem);
}

describe('BookingsService (US-09 & US-10)', () => {
  let lessonsService: LessonsService;
  let walletService: WalletService;
  let bookingsService: BookingsService;

  const educatorId = 'edu-1';
  const pupilId = 'pupil-1';
  const otherPupilId = 'pupil-2';
  const slotStart = '2099-12-20T10:00:00.000Z';

  beforeEach(async () => {
    lessonsService = new LessonsService();
    walletService = new WalletService(new LedgerStore());
    bookingsService = new BookingsService(lessonsService, walletService);

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId,
      subject: 'Linear Algebra',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 8,
    });

    await walletService.grantWelcomeBalance(pupilId, 10);
    await walletService.grantWelcomeBalance(otherPupilId, 10);
  });

  it('creates a PENDING booking with tokenCost copied from the lesson listing (US-09 / T-15)', async () => {
    const booking = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    expect(booking).toMatchObject({
      lessonId: 'lsn-1',
      pupilId,
      educatorId,
      startsAt: slotStart,
      endsAt: '2099-12-20T11:00:00.000Z',
      tokenCost: 8,
      status: 'PENDING',
      meetingLink: null,
      disputeDeadline: null,
    });
    // Tokens are checked on booking creation, not held until confirmation.
    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('rejects self-booking with 403 SELF_BOOKING_NOT_ALLOWED (US-09 / T-16)', async () => {
    await walletService.grantWelcomeBalance(educatorId, 20);
    try {
      await bookingsService.createBooking(educatorId, {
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

  it('rejects taken or overlapping slots with 409 SLOT_UNAVAILABLE (US-09 / T-16)', async () => {
    await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    try {
      await bookingsService.createBooking(otherPupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-20T10:30:00.000Z',
      });
      fail('Expected ProblemException');
    } catch (err) {
      expect((err as ProblemException).problem).toMatchObject({
        status: HttpStatus.CONFLICT,
        code: 'SLOT_UNAVAILABLE',
      });
    }
  });

  it('rejects low balance with 409 INSUFFICIENT_TOKENS (US-09 / T-16)', async () => {
    await lessonsService.registerLesson({
      id: 'lsn-expensive',
      educatorId,
      subject: 'Compilers',
      level: 'ADVANCED',
      durationMinutes: 60,
      price: 15,
    });

    try {
      await bookingsService.createBooking(pupilId, {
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
    const booking = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    const confirmed = await bookingsService.confirmBooking(
      educatorId,
      booking.id,
    );
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.meetingLink).toBeTruthy();
    // US-15: the room name must not be guessable from the booking ID.
    expect(confirmed.meetingLink).not.toContain(booking.id);
    expect(confirmed.disputeDeadline).toBe('2099-12-21T11:00:00.000Z');

    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 2,
      heldTokens: 8,
    });

    const history = await walletService.listTransactions(pupilId);
    expect(history[0]).toMatchObject({
      type: 'ESCROW_HOLD',
      amount: -8,
      bookingId: booking.id,
    });
  });

  it('rejects confirming a non-pending booking with 409 INVALID_STATUS_TRANSITION (US-10 / T-18)', async () => {
    const booking = await bookingsService.createBooking(pupilId, {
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
    const booking = await bookingsService.createBooking(pupilId, {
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

    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 2,
      heldTokens: 8,
    });
  });

  it('rejects confirmation by a non-educator with 403 FORBIDDEN', async () => {
    const booking = await bookingsService.createBooking(pupilId, {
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

  describe('request validation (US-09)', () => {
    it.each([
      ['an empty body', undefined],
      ['a missing lessonId', { startsAt: slotStart }],
      ['a blank lessonId', { lessonId: '  ', startsAt: slotStart }],
      ['a non-string startsAt', { lessonId: 'lsn-1', startsAt: 123 }],
    ])('rejects %s with 400 VALIDATION_ERROR', async (_label, body) => {
      await expectProblem(
        () => bookingsService.createBooking(pupilId, body as NewBookingDto),
        {
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
        },
      );
    });

    it('rejects an unparseable startsAt with 400 VALIDATION_ERROR', async () => {
      await expectProblem(
        () =>
          bookingsService.createBooking(pupilId, {
            lessonId: 'lsn-1',
            startsAt: 'next tuesday',
          }),
        {
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          detail: 'startsAt must be a valid ISO-8601 date-time string',
        },
      );
    });

    it('rejects a startsAt in the past with 400 VALIDATION_ERROR', async () => {
      const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      await expectProblem(
        () =>
          bookingsService.createBooking(pupilId, {
            lessonId: 'lsn-1',
            startsAt: past,
          }),
        {
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
          detail: 'startsAt must be in the future',
        },
      );
    });

    it('returns 404 NOT_FOUND for an unknown or inactive lesson', async () => {
      await lessonsService.registerLesson({
        id: 'lsn-inactive',
        educatorId,
        subject: 'Statistics',
        level: 'BEGINNER',
        durationMinutes: 30,
        price: 4,
        active: false,
      });

      for (const lessonId of ['lsn-missing', 'lsn-inactive']) {
        await expectProblem(
          () =>
            bookingsService.createBooking(pupilId, {
              lessonId,
              startsAt: slotStart,
            }),
          { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' },
        );
      }
    });
  });

  describe('repeated lesson limit (US-09 / BR-12)', () => {
    const startAt = (dayOffset: number): string =>
      new Date(Date.parse(slotStart) + dayOffset * DAY_MS).toISOString();

    afterEach(() => {
      delete process.env.REPEAT_LESSON_LIMIT;
      delete process.env.REPEAT_LESSON_WINDOW_DAYS;
    });

    it('rejects the next booking with 403 REPEAT_LIMIT_REACHED once the pair reaches the limit', async () => {
      for (let day = 0; day < DEFAULT_REPEAT_LESSON_LIMIT; day += 1) {
        await bookingsService.createBooking(pupilId, {
          lessonId: 'lsn-1',
          startsAt: startAt(day),
        });
      }

      await expectProblem(
        () =>
          bookingsService.createBooking(pupilId, {
            lessonId: 'lsn-1',
            startsAt: startAt(DEFAULT_REPEAT_LESSON_LIMIT),
          }),
        { status: HttpStatus.FORBIDDEN, code: 'REPEAT_LIMIT_REACHED' },
      );

      // Another pupil is not affected by this pair's limit.
      expect(
        (
          await bookingsService.createBooking(otherPupilId, {
            lessonId: 'lsn-1',
            startsAt: startAt(DEFAULT_REPEAT_LESSON_LIMIT),
          })
        ).status,
      ).toBe('PENDING');
    });

    it('only counts bookings within the window and honours the environment settings', async () => {
      process.env.REPEAT_LESSON_LIMIT = '1';
      process.env.REPEAT_LESSON_WINDOW_DAYS = '7';
      const service = new BookingsService(lessonsService, walletService);

      await service.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: startAt(0),
      });

      await expectProblem(
        () =>
          service.createBooking(pupilId, {
            lessonId: 'lsn-1',
            startsAt: startAt(6),
          }),
        {
          code: 'REPEAT_LIMIT_REACHED',
          detail:
            'At most 1 lesson(s) with the same educator are allowed within 7 days',
        },
      );

      expect(
        (
          await service.createBooking(pupilId, {
            lessonId: 'lsn-1',
            startsAt: startAt(7),
          })
        ).status,
      ).toBe('PENDING');
    });

    it('fails fast on an invalid limit setting', () => {
      process.env.REPEAT_LESSON_LIMIT = 'zero';
      expect(() => new BookingsService(lessonsService, walletService)).toThrow(
        'REPEAT_LESSON_LIMIT must be a positive integer',
      );
    });
  });

  describe('dispute window (US-12 / BR-08, #219)', () => {
    afterEach(() => {
      delete process.env.DISPUTE_WINDOW_HOURS;
    });

    async function confirmWith(service: BookingsService) {
      const booking = await service.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: slotStart,
      });
      return service.confirmBooking(educatorId, booking.id);
    }

    it('sets disputeDeadline to the lesson end plus DISPUTE_WINDOW_HOURS and pays out after it', async () => {
      process.env.DISPUTE_WINDOW_HOURS = '0.5';
      const service = new BookingsService(lessonsService, walletService);

      const confirmed = await confirmWith(service);
      // 1-hour lesson 10:00 -> 11:00, plus 30 minutes.
      expect(confirmed.disputeDeadline).toBe('2099-12-20T11:30:00.000Z');

      await service.completeDueBookings(new Date('2099-12-20T11:29:59.000Z'));
      expect((await service.getBooking(pupilId, confirmed.id)).status).toBe(
        'CONFIRMED',
      );

      await service.completeDueBookings(new Date('2099-12-20T11:30:00.000Z'));
      expect((await service.getBooking(pupilId, confirmed.id)).status).toBe(
        'COMPLETED',
      );
      expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(8);
    });

    it('uses the lesson end as disputeDeadline when the window is 0', async () => {
      process.env.DISPUTE_WINDOW_HOURS = '0';
      const service = new BookingsService(lessonsService, walletService);

      const confirmed = await confirmWith(service);
      expect(confirmed.disputeDeadline).toBe(confirmed.endsAt);
    });

    it('keeps 24 hours when DISPUTE_WINDOW_HOURS is empty', async () => {
      process.env.DISPUTE_WINDOW_HOURS = ' ';
      const service = new BookingsService(lessonsService, walletService);

      const confirmed = await confirmWith(service);
      expect(confirmed.disputeDeadline).toBe('2099-12-21T11:00:00.000Z');
    });

    it.each(['-1', 'one day'])(
      'fails fast on an invalid window setting "%s"',
      (value) => {
        process.env.DISPUTE_WINDOW_HOURS = value;
        expect(
          () => new BookingsService(lessonsService, walletService),
        ).toThrow('DISPUTE_WINDOW_HOURS must be a number of 0 or more');
      },
    );
  });

  describe('getBooking', () => {
    it('returns the booking to its pupil and educator', async () => {
      const booking = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: slotStart,
      });

      expect((await bookingsService.getBooking(pupilId, booking.id)).id).toBe(
        booking.id,
      );
      expect(
        (await bookingsService.getBooking(educatorId, booking.id)).id,
      ).toBe(booking.id);
    });

    it('returns 403 FORBIDDEN to other users and 404 NOT_FOUND for unknown ids', async () => {
      const booking = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: slotStart,
      });

      await expectProblem(
        () => bookingsService.getBooking(otherPupilId, booking.id),
        { status: HttpStatus.FORBIDDEN, code: 'FORBIDDEN' },
      );
      await expectProblem(
        () => bookingsService.getBooking(pupilId, 'bkg-missing'),
        {
          status: HttpStatus.NOT_FOUND,
          code: 'NOT_FOUND',
        },
      );
    });

    it('returns a copy so callers cannot change the stored booking', async () => {
      const booking = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: slotStart,
      });
      const copy = await bookingsService.getBooking(pupilId, booking.id);
      copy.status = 'COMPLETED';

      expect(
        (await bookingsService.getBooking(pupilId, booking.id)).status,
      ).toBe('PENDING');
    });
  });

  it('returns 404 NOT_FOUND when confirming an unknown booking', async () => {
    await expect(
      bookingsService.confirmBooking(educatorId, 'bkg-missing'),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' },
    });
  });

  it('keeps the booking PENDING when the pupil can no longer pay at confirmation', async () => {
    await lessonsService.registerLesson({
      id: 'lsn-2',
      educatorId: 'edu-2',
      subject: 'Physics',
      level: 'ADVANCED',
      durationMinutes: 60,
      price: 8,
    });
    const first = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });
    const second = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-2',
      startsAt: slotStart,
    });

    await bookingsService.confirmBooking(educatorId, first.id);
    await expect(
      bookingsService.confirmBooking('edu-2', second.id),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.CONFLICT, code: 'INSUFFICIENT_TOKENS' },
    });

    expect(await bookingsService.getBooking(pupilId, second.id)).toMatchObject({
      status: 'PENDING',
      meetingLink: null,
      disputeDeadline: null,
    });
    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 2,
      heldTokens: 8,
    });
  });

  describe('listBookings (#216)', () => {
    it('returns an empty list for a user with no bookings', async () => {
      expect(await bookingsService.listBookings('usr-none')).toEqual([]);
    });

    it('returns only bookings where the user is pupil or educator, ordered by startsAt descending', async () => {
      await lessonsService.registerLesson({
        id: 'lsn-by-pupil',
        educatorId: pupilId,
        subject: 'Calculus',
        level: 'BEGINNER',
        durationMinutes: 60,
        price: 5,
      });
      await lessonsService.registerLesson({
        id: 'lsn-outsider',
        educatorId: 'edu-outsider',
        subject: 'History',
        level: 'BEGINNER',
        durationMinutes: 60,
        price: 5,
      });
      await walletService.grantWelcomeBalance('pupil-outsider', 10);

      const asPupilEarlier = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-20T10:00:00.000Z',
      });
      const asEducatorLater = await bookingsService.createBooking(
        otherPupilId,
        {
          lessonId: 'lsn-by-pupil',
          startsAt: '2099-12-21T10:00:00.000Z',
        },
      );
      // Unrelated booking that must never be returned for pupilId or educatorId
      await bookingsService.createBooking('pupil-outsider', {
        lessonId: 'lsn-outsider',
        startsAt: '2099-12-22T10:00:00.000Z',
      });

      const pupilList = await bookingsService.listBookings(pupilId);
      expect(pupilList.map((b) => b.id)).toEqual([
        asEducatorLater.id,
        asPupilEarlier.id,
      ]);

      const educatorList = await bookingsService.listBookings(educatorId);
      expect(educatorList.map((b) => b.id)).toEqual([asPupilEarlier.id]);

      // Returned objects are defensive copies
      pupilList[0].status = 'COMPLETED';
      expect(
        (await bookingsService.getBooking(pupilId, asEducatorLater.id)).status,
      ).toBe('PENDING');
    });

    it('filters bookings by status', async () => {
      const pending = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-20T10:00:00.000Z',
      });
      const toConfirm = await bookingsService.createBooking(otherPupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-21T10:00:00.000Z',
      });
      const toCancel = await bookingsService.createBooking(otherPupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-22T10:00:00.000Z',
      });

      await bookingsService.confirmBooking(educatorId, toConfirm.id);
      await bookingsService.cancelBooking(otherPupilId, toCancel.id);

      expect(
        (await bookingsService.listBookings(educatorId, 'PENDING')).map(
          (b) => b.id,
        ),
      ).toEqual([pending.id]);
      expect(
        (await bookingsService.listBookings(educatorId, 'CONFIRMED')).map(
          (b) => b.id,
        ),
      ).toEqual([toConfirm.id]);
      expect(
        (await bookingsService.listBookings(educatorId, 'CANCELLED')).map(
          (b) => b.id,
        ),
      ).toEqual([toCancel.id]);
      expect(
        await bookingsService.listBookings(educatorId, 'COMPLETED'),
      ).toEqual([]);
    });
  });
});
