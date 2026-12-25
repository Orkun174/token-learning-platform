import { HttpStatus } from '@nestjs/common';
import { ProblemException } from '../common/problem.exception';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

describe('BookingsController (listBookings #216)', () => {
  let lessonsService: LessonsService;
  let walletService: WalletService;
  let bookingsService: BookingsService;
  let controller: BookingsController;

  const educator = { userId: 'edu-1', role: 'USER' as const };
  const pupil = { userId: 'pupil-1', role: 'USER' as const };

  beforeEach(async () => {
    lessonsService = new LessonsService();
    walletService = new WalletService(new LedgerStore());
    bookingsService = new BookingsService(lessonsService, walletService);
    controller = new BookingsController(bookingsService);

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId: educator.userId,
      subject: 'Linear Algebra',
      level: 'INTERMEDIATE',
      durationMinutes: 60,
      price: 5,
    });
    await walletService.grantWelcomeBalance(pupil.userId, 10);
  });

  it('lists bookings without status, with empty status, and with a valid status filter', async () => {
    const first = await controller.createBooking(pupil, {
      lessonId: 'lsn-1',
      startsAt: '2099-12-20T10:00:00.000Z',
    });
    const second = await controller.createBooking(pupil, {
      lessonId: 'lsn-1',
      startsAt: '2099-12-21T10:00:00.000Z',
    });
    await controller.confirmBooking(educator, second.id);

    expect(await controller.listBookings(educator)).toHaveLength(2);
    expect(await controller.listBookings(educator, '   ')).toHaveLength(2);
    expect(
      (await controller.listBookings(educator, 'PENDING')).map((b) => b.id),
    ).toEqual([first.id]);
    expect(
      (await controller.listBookings(educator, 'CONFIRMED')).map((b) => b.id),
    ).toEqual([second.id]);
  });

  it('rejects invalid or repeated status query values with 400 VALIDATION_ERROR', async () => {
    for (const invalid of ['UNKNOWN', 'pending', ['PENDING', 'CONFIRMED']]) {
      try {
        await controller.listBookings(educator, invalid);
        fail('Expected ProblemException');
      } catch (err) {
        expect(err).toBeInstanceOf(ProblemException);
        expect((err as ProblemException).problem).toMatchObject({
          status: HttpStatus.BAD_REQUEST,
          code: 'VALIDATION_ERROR',
        });
      }
    }
  });
  it('enforces auth guard metadata on controller (401 guard coverage)', () => {
    const guards: unknown = Reflect.getMetadata(
      '__guards__',
      BookingsController,
    );
    expect(
      Array.isArray(guards) ? guards.length : Boolean(guards),
    ).toBeTruthy();
  });
  it('rejects cancelling another user booking with 403 and lists CANCELLED bookings', async () => {
    const b = await controller.createBooking(pupil, {
      lessonId: 'lsn-1',
      startsAt: '2099-12-22T10:00:00.000Z',
    });
    await expect(
      controller.cancelBooking({ userId: 'stranger-1', role: 'USER' }, b.id),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.FORBIDDEN, code: 'FORBIDDEN' },
    });
    await controller.cancelBooking(pupil, b.id);
    expect(
      (await controller.listBookings(pupil, 'CANCELLED')).some(
        (x) => x.id === b.id,
      ),
    ).toBe(true);
  });
  it('returns 409 INVALID_STATUS_TRANSITION when cancelling twice', async () => {
    const b = await controller.createBooking(pupil, {
      lessonId: 'lsn-1',
      startsAt: '2099-12-23T10:00:00.000Z',
    });
    await controller.cancelBooking(pupil, b.id);
    await expect(controller.cancelBooking(pupil, b.id)).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    });
  });
});
