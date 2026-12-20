import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { BookingsService } from './bookings.service';
import { Booking } from './bookings.types';
import {
  DEFAULT_AUTO_COMPLETE_INTERVAL_SECONDS,
  LessonCompletionScheduler,
  readAutoCompleteIntervalSeconds,
} from './lesson-completion.scheduler';

const HOUR_MS = 60 * 60 * 1000;

describe('US-12 lesson auto-completion', () => {
  const educatorId = 'edu-1';
  const pupilId = 'pupil-1';
  const slotStart = '2099-12-20T10:00:00.000Z';
  // The 60-minute lesson ends at 11:00, so the dispute window closes at 11:00 next day.
  const lessonEnd = Date.parse('2099-12-20T11:00:00.000Z');
  const deadline = new Date(lessonEnd + 24 * HOUR_MS);

  let lessonsService: LessonsService;
  let walletService: WalletService;
  let bookingsService: BookingsService;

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
    await walletService.grantWelcomeBalance(pupilId, 40);
    await walletService.grantWelcomeBalance(educatorId, 10);
  });

  async function confirmedBooking(startsAt = slotStart): Promise<Booking> {
    const booking = await bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt,
    });
    return bookingsService.confirmBooking(educatorId, booking.id);
  }

  async function releaseEntries(userId: string) {
    return (await walletService.listTransactions(userId, 100)).filter(
      (e) => e.type === 'ESCROW_RELEASE',
    );
  }

  describe('BookingsService.completeDueBookings', () => {
    it('leaves a confirmed lesson alone until 24 hours after its end time', async () => {
      const booking = await confirmedBooking();
      expect(booking.disputeDeadline).toBe(deadline.toISOString());

      const { completed } = await bookingsService.completeDueBookings(
        new Date(deadline.getTime() - 1),
      );

      expect(completed).toHaveLength(0);
      expect(
        (await bookingsService.getBooking(pupilId, booking.id)).status,
      ).toBe('CONFIRMED');
      expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(
        10,
      );
    });

    it('completes the lesson and pays the educator with one ESCROW_RELEASE (T-19)', async () => {
      const booking = await confirmedBooking();

      const { completed, failed } =
        await bookingsService.completeDueBookings(deadline);

      expect(failed).toHaveLength(0);
      expect(completed.map((b) => b.id)).toEqual([booking.id]);
      expect(
        await bookingsService.getBooking(educatorId, booking.id),
      ).toMatchObject({
        status: 'COMPLETED',
        tokenCost: 8,
      });
      expect(await walletService.getBalance(pupilId)).toEqual({
        userId: pupilId,
        tokenBalance: 32,
        heldTokens: 0,
      });
      expect(await walletService.getBalance(educatorId)).toEqual({
        userId: educatorId,
        tokenBalance: 18,
        heldTokens: 0,
      });
      expect(await releaseEntries(educatorId)).toEqual([
        expect.objectContaining({ amount: 8, bookingId: booking.id }),
      ]);
      expect(await releaseEntries(pupilId)).toEqual([
        expect.objectContaining({ amount: -8, bookingId: booking.id }),
      ]);
    });

    it('pays exactly once when the job runs again or twice in parallel (T-20)', async () => {
      const booking = await confirmedBooking();
      const later = new Date(deadline.getTime() + HOUR_MS);

      const [a, b] = await Promise.all([
        bookingsService.completeDueBookings(later),
        bookingsService.completeDueBookings(later),
      ]);
      const again = await bookingsService.completeDueBookings(later);

      expect(a.completed.length + b.completed.length).toBe(1);
      expect(again.completed).toHaveLength(0);
      expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(
        18,
      );
      expect(await releaseEntries(educatorId)).toHaveLength(1);
      expect(
        (await bookingsService.getBooking(pupilId, booking.id)).status,
      ).toBe('COMPLETED');
    });

    it('does not pay twice even if the release key already exists', async () => {
      const booking = await confirmedBooking();
      await walletService.releaseEscrow(pupilId, educatorId, booking.id, 8);

      const { completed } = await bookingsService.completeDueBookings(deadline);

      expect(completed).toHaveLength(1);
      expect(await releaseEntries(educatorId)).toHaveLength(1);
      expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(
        18,
      );
    });

    it('skips pending, disputed and cancelled bookings', async () => {
      const pending = await bookingsService.createBooking(pupilId, {
        lessonId: 'lsn-1',
        startsAt: '2099-12-21T10:00:00.000Z',
      });
      const disputed = await confirmedBooking('2099-12-22T10:00:00.000Z');
      const cancelled = await confirmedBooking('2099-12-23T10:00:00.000Z');
      const store = bookingsService['bookingsRepo'];
      await store.update({ ...disputed, status: 'DISPUTED' });
      await store.update({ ...cancelled, status: 'CANCELLED' });

      const { completed } = await bookingsService.completeDueBookings(
        new Date('2100-01-31T00:00:00.000Z'),
      );

      expect(completed).toHaveLength(0);
      expect(
        (await bookingsService.getBooking(pupilId, pending.id)).status,
      ).toBe('PENDING');
      expect(await releaseEntries(educatorId)).toHaveLength(0);
    });

    it('completes only the bookings that are due', async () => {
      const early = await confirmedBooking('2099-12-20T10:00:00.000Z');
      const late = await confirmedBooking('2099-12-25T10:00:00.000Z');

      const { completed } = await bookingsService.completeDueBookings(deadline);

      expect(completed.map((b) => b.id)).toEqual([early.id]);
      expect((await bookingsService.getBooking(pupilId, late.id)).status).toBe(
        'CONFIRMED',
      );
    });

    it('keeps a booking CONFIRMED when the release fails and still completes the others', async () => {
      const broken = await confirmedBooking('2099-12-20T10:00:00.000Z');
      const healthy = await confirmedBooking('2099-12-20T12:00:00.000Z');
      const original = walletService.releaseEscrow.bind(walletService);
      jest
        .spyOn(walletService, 'releaseEscrow')
        .mockImplementation((p, e, bookingId, cost) => {
          if (bookingId === broken.id) {
            throw new Error('ledger unavailable');
          }
          return original(p, e, bookingId, cost);
        });

      const { completed, failed } = await bookingsService.completeDueBookings(
        new Date('2100-01-31T00:00:00.000Z'),
      );

      expect(completed.map((b) => b.id)).toEqual([healthy.id]);
      expect(failed.map((f) => f.bookingId)).toEqual([broken.id]);
      expect(
        (await bookingsService.getBooking(pupilId, broken.id)).status,
      ).toBe('CONFIRMED');
    });
  });

  describe('LessonCompletionScheduler', () => {
    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it('runs the job on the configured interval and stops on shutdown', async () => {
      jest.useFakeTimers();
      const spy = jest
        .spyOn(bookingsService, 'completeDueBookings')
        .mockResolvedValue({ completed: [], failed: [] });
      const scheduler = new LessonCompletionScheduler(bookingsService, 30);

      scheduler.onApplicationBootstrap();
      await jest.advanceTimersByTimeAsync(30_000);
      expect(spy).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(30_000);
      expect(spy).toHaveBeenCalledTimes(2);

      scheduler.onApplicationShutdown();
      await jest.advanceTimersByTimeAsync(90_000);
      expect(spy).toHaveBeenCalledTimes(2);
    });

    it('does nothing when the interval is 0', async () => {
      jest.useFakeTimers();
      const spy = jest.spyOn(bookingsService, 'completeDueBookings');
      const scheduler = new LessonCompletionScheduler(bookingsService, 0);

      scheduler.onApplicationBootstrap();
      await jest.advanceTimersByTimeAsync(10 * 60_000);
      scheduler.onApplicationShutdown();

      expect(spy).not.toHaveBeenCalled();
    });

    it('completes due lessons in one pass and returns how many', async () => {
      await confirmedBooking();
      const scheduler = new LessonCompletionScheduler(bookingsService, 0);

      await expect(scheduler.runOnce(deadline)).resolves.toBe(1);
      await expect(scheduler.runOnce(deadline)).resolves.toBe(0);
      expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(
        18,
      );
    });

    it('logs failed bookings and keeps running', async () => {
      jest.spyOn(bookingsService, 'completeDueBookings').mockResolvedValue({
        completed: [],
        failed: [{ bookingId: 'bkg-9', error: new Error('boom') }],
      });
      const scheduler = new LessonCompletionScheduler(bookingsService, 0);
      const logError = jest
        .spyOn(scheduler['logger'], 'error')
        .mockImplementation(() => undefined);

      await expect(scheduler.runOnce()).resolves.toBe(0);
      expect(logError).toHaveBeenCalledWith(
        expect.stringContaining('bkg-9: boom'),
      );
    });

    it('survives an unexpected error in the job', async () => {
      jest
        .spyOn(bookingsService, 'completeDueBookings')
        .mockRejectedValue(new Error('store down'));
      const scheduler = new LessonCompletionScheduler(bookingsService, 0);
      const logError = jest
        .spyOn(scheduler['logger'], 'error')
        .mockImplementation(() => undefined);

      await expect(scheduler.runOnce()).resolves.toBe(0);
      expect(logError).toHaveBeenCalledWith(
        expect.stringContaining('store down'),
      );
    });

    it('skips a pass while the previous one is still running', async () => {
      let finish: () => void = () => undefined;
      const spy = jest
        .spyOn(bookingsService, 'completeDueBookings')
        .mockImplementation(
          () =>
            new Promise((resolve) => {
              finish = () => resolve({ completed: [], failed: [] });
            }),
        );
      const scheduler = new LessonCompletionScheduler(bookingsService, 0);

      const first = scheduler.runOnce();
      await expect(scheduler.runOnce()).resolves.toBe(0);
      finish();
      await first;

      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('readAutoCompleteIntervalSeconds', () => {
    it('defaults to 60 seconds', () => {
      expect(readAutoCompleteIntervalSeconds({})).toBe(
        DEFAULT_AUTO_COMPLETE_INTERVAL_SECONDS,
      );
    });

    it('reads the setting and accepts 0 to turn the job off', () => {
      expect(
        readAutoCompleteIntervalSeconds({
          AUTO_COMPLETE_INTERVAL_SECONDS: '15',
        }),
      ).toBe(15);
      expect(
        readAutoCompleteIntervalSeconds({
          AUTO_COMPLETE_INTERVAL_SECONDS: '0',
        }),
      ).toBe(0);
    });

    it.each(['-1', '1.5', 'often'])('rejects "%s"', (value) => {
      expect(() =>
        readAutoCompleteIntervalSeconds({
          AUTO_COMPLETE_INTERVAL_SECONDS: value,
        }),
      ).toThrow(/non-negative integer/);
    });
  });
});
