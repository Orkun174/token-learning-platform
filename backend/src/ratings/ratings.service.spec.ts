import { HttpStatus } from '@nestjs/common';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { InMemoryRatingsRepository } from './ratings.repository';
import { RatingsService } from './ratings.service';

async function expectProblem(
  fn: () => unknown,
  problem: Record<string, unknown>,
): Promise<void> {
  let thrown: unknown;
  try {
    await fn();
  } catch (err) {
    thrown = err;
  }
  expect(thrown).toBeInstanceOf(ProblemException);
  expect((thrown as ProblemException).problem).toMatchObject(problem);
}

describe('RatingsService (US-17 / T-27, T-28)', () => {
  let lessonsService: LessonsService;
  let walletService: WalletService;
  let bookingsService: BookingsService;
  let ratingsService: RatingsService;

  const educatorId = 'edu-1';
  const pupilId = 'pupil-1';
  const otherPupilId = 'pupil-2';
  const slotStart = '2099-12-20T10:00:00.000Z';
  const afterDisputeWindow = new Date('2099-12-22T12:00:00.000Z');

  beforeEach(async () => {
    lessonsService = new LessonsService();
    walletService = new WalletService(new LedgerStore());
    bookingsService = new BookingsService(lessonsService, walletService);
    ratingsService = new RatingsService(
      bookingsService,
      new InMemoryRatingsRepository(),
    );

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId,
      subject: 'Linear Algebra',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 5,
    });
    await walletService.grantWelcomeBalance(pupilId, 20);
    await walletService.grantWelcomeBalance(otherPupilId, 20);
  });

  async function createCompletedBooking(
    bookingPupilId: string,
    startsAt: string,
  ) {
    const created = await bookingsService.createBooking(bookingPupilId, {
      lessonId: 'lsn-1',
      startsAt,
    });
    await bookingsService.confirmBooking(educatorId, created.id);
    await bookingsService.completeDueBookings(afterDisputeWindow);
    return created;
  }

  it('lets each participant rate the other once on a completed lesson and updates user scores', async () => {
    const booking1 = await createCompletedBooking(pupilId, slotStart);
    const booking2 = await createCompletedBooking(
      otherPupilId,
      '2099-12-20T12:00:00.000Z',
    );

    expect(await ratingsService.getUserRatingSummary(educatorId)).toEqual({
      userId: educatorId,
      ratingAverage: 0,
      ratingCount: 0,
    });

    const pupilRating = await ratingsService.rateBooking(pupilId, booking1.id, {
      score: 5,
      comment: '  Clear explanation  ',
    });
    expect(pupilRating).toMatchObject({
      bookingId: booking1.id,
      raterId: pupilId,
      rateeId: educatorId,
      score: 5,
      comment: 'Clear explanation',
    });

    const educatorRating = await ratingsService.rateBooking(
      educatorId,
      booking1.id,
      {
        score: 4,
      },
    );
    expect(educatorRating).toMatchObject({
      bookingId: booking1.id,
      raterId: educatorId,
      rateeId: pupilId,
      score: 4,
    });
    expect(educatorRating.comment).toBeUndefined();

    await ratingsService.rateBooking(otherPupilId, booking2.id, { score: 4 });

    expect(await ratingsService.getUserRatingSummary(educatorId)).toEqual({
      userId: educatorId,
      ratingAverage: 4.5,
      ratingCount: 2,
    });
    expect(await ratingsService.getUserRatingSummary(pupilId)).toEqual({
      userId: pupilId,
      ratingAverage: 4,
      ratingCount: 1,
    });
  });

  it('rejects rating an incomplete lesson with 409 INVALID_STATUS_TRANSITION', async () => {
    const pending = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt: slotStart,
    });

    await expectProblem(
      () => ratingsService.rateBooking(pupilId, pending.id, { score: 5 }),
      {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    );

    await bookingsService.confirmBooking(educatorId, pending.id);
    await expectProblem(
      () => ratingsService.rateBooking(pupilId, pending.id, { score: 5 }),
      {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    );
  });

  it('rejects duplicate rating by the same user with 409 ALREADY_RATED', async () => {
    const completed = await createCompletedBooking(pupilId, slotStart);
    await ratingsService.rateBooking(pupilId, completed.id, { score: 5 });

    await expectProblem(
      () => ratingsService.rateBooking(pupilId, completed.id, { score: 3 }),
      {
        status: HttpStatus.CONFLICT,
        code: 'ALREADY_RATED',
      },
    );
  });

  it('rejects non-participants (403) and unknown bookings (404)', async () => {
    const completed = await createCompletedBooking(pupilId, slotStart);

    await expectProblem(
      () =>
        ratingsService.rateBooking(otherPupilId, completed.id, { score: 5 }),
      {
        status: HttpStatus.FORBIDDEN,
        code: 'FORBIDDEN',
      },
    );
    await expectProblem(
      () => ratingsService.rateBooking(pupilId, 'bkg-missing', { score: 5 }),
      {
        status: HttpStatus.NOT_FOUND,
        code: 'NOT_FOUND',
      },
    );
  });

  it('validates score (integer 1-5) and comment type (400 VALIDATION_ERROR)', async () => {
    const completed = await createCompletedBooking(pupilId, slotStart);

    for (const badBody of [
      null,
      {},
      { score: 0 },
      { score: 6 },
      { score: 4.5 },
      { score: '5' },
      { score: 5, comment: 123 },
    ]) {
      await expectProblem(
        () =>
          ratingsService.rateBooking(
            pupilId,
            completed.id,
            badBody as unknown as { score?: unknown; comment?: unknown },
          ),
        {
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
        },
      );
    }
  });
});
