import { HttpStatus } from '@nestjs/common';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { Booking } from './bookings.types';

describe('US-11 cancel a booking and refund held tokens', () => {
  const educatorId = 'edu-1';
  const pupilId = 'pupil-1';
  const strangerId = 'user-9';
  const slotStart = '2099-12-20T10:00:00.000Z';
  const beforeStart = new Date('2099-12-19T10:00:00.000Z');

  let walletService: WalletService;
  let bookingsService: BookingsService;

  beforeEach(async () => {
    const lessonsService = new LessonsService();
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
  });

  function pendingBooking(startsAt = slotStart): Promise<Booking> {
    return bookingsService.createBooking(pupilId, {
      lessonId: 'lsn-1',
      startsAt,
    });
  }

  async function confirmedBooking(): Promise<Booking> {
    return bookingsService.confirmBooking(
      educatorId,
      (await pendingBooking()).id,
    );
  }

  async function entries(type: string) {
    return (await walletService.listTransactions(pupilId, 100)).filter(
      (e) => e.type === type,
    );
  }

  it('cancels a PENDING booking without a ledger entry (FR-19)', async () => {
    const booking = await pendingBooking();

    const cancelled = await bookingsService.cancelBooking(
      pupilId,
      booking.id,
      beforeStart,
    );

    expect(cancelled).toMatchObject({ status: 'CANCELLED', meetingLink: null });
    expect(await entries('ESCROW_REFUND')).toHaveLength(0);
    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('cancels a CONFIRMED booking and refunds the held tokens to the pupil (T-21)', async () => {
    const booking = await confirmedBooking();
    expect(await walletService.getBalance(pupilId)).toMatchObject({
      tokenBalance: 2,
      heldTokens: 8,
    });

    const cancelled = await bookingsService.cancelBooking(
      pupilId,
      booking.id,
      beforeStart,
    );

    expect(cancelled).toMatchObject({
      id: booking.id,
      status: 'CANCELLED',
      meetingLink: null,
    });
    expect(await walletService.getBalance(pupilId)).toEqual({
      userId: pupilId,
      tokenBalance: 10,
      heldTokens: 0,
    });
    expect(await entries('ESCROW_REFUND')).toEqual([
      expect.objectContaining({ amount: 8, bookingId: booking.id }),
    ]);
  });

  it('lets the educator cancel too, and the refund still goes to the pupil', async () => {
    const booking = await confirmedBooking();

    await bookingsService.cancelBooking(educatorId, booking.id, beforeStart);

    expect((await walletService.getBalance(pupilId)).tokenBalance).toBe(10);
    expect((await walletService.getBalance(educatorId)).tokenBalance).toBe(0);
  });

  it('frees the slot so it can be booked again', async () => {
    const booking = await confirmedBooking();
    await bookingsService.cancelBooking(pupilId, booking.id, beforeStart);

    expect((await pendingBooking()).status).toBe('PENDING');
  });

  it('refunds once when two cancellations race', async () => {
    const booking = await confirmedBooking();

    const results = await Promise.allSettled([
      bookingsService.cancelBooking(pupilId, booking.id, beforeStart),
      bookingsService.cancelBooking(educatorId, booking.id, beforeStart),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(
      (results.find((r) => r.status === 'rejected') as PromiseRejectedResult)
        .reason,
    ).toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    });
    expect(await entries('ESCROW_REFUND')).toHaveLength(1);
    expect((await walletService.getBalance(pupilId)).tokenBalance).toBe(10);
  });

  it.each(['COMPLETED', 'CANCELLED', 'DISPUTED', 'NO_SHOW'] as const)(
    'returns 409 INVALID_STATUS_TRANSITION for a %s booking (T-22)',
    async (status) => {
      const booking = await confirmedBooking();
      await bookingsService['bookingsRepo'].update({ ...booking, status });

      await expect(
        bookingsService.cancelBooking(pupilId, booking.id, beforeStart),
      ).rejects.toMatchObject({
        problem: {
          status: HttpStatus.CONFLICT,
          code: 'INVALID_STATUS_TRANSITION',
        },
      });
      expect(await entries('ESCROW_REFUND')).toHaveLength(0);
    },
  );

  it('returns 409 for a CONFIRMED lesson that has already started', async () => {
    const booking = await confirmedBooking();

    await expect(
      bookingsService.cancelBooking(
        pupilId,
        booking.id,
        new Date(Date.parse(slotStart)),
      ),
    ).rejects.toMatchObject({
      problem: {
        status: HttpStatus.CONFLICT,
        code: 'INVALID_STATUS_TRANSITION',
      },
    });
    expect((await bookingsService.getBooking(pupilId, booking.id)).status).toBe(
      'CONFIRMED',
    );
    expect((await walletService.getBalance(pupilId)).heldTokens).toBe(8);
  });

  it('returns 403 FORBIDDEN for someone who is not a participant', async () => {
    const booking = await pendingBooking();

    await expect(
      bookingsService.cancelBooking(strangerId, booking.id, beforeStart),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.FORBIDDEN, code: 'FORBIDDEN' },
    });
    expect((await bookingsService.getBooking(pupilId, booking.id)).status).toBe(
      'PENDING',
    );
  });

  it('returns 404 NOT_FOUND for an unknown booking', async () => {
    await expect(
      bookingsService.cancelBooking(pupilId, 'bkg-missing', beforeStart),
    ).rejects.toMatchObject({
      problem: { status: HttpStatus.NOT_FOUND, code: 'NOT_FOUND' },
    });
  });

  it('keeps the booking CONFIRMED when the refund fails', async () => {
    const booking = await confirmedBooking();
    jest.spyOn(walletService, 'refundEscrow').mockImplementation(() => {
      throw new Error('ledger unavailable');
    });

    await expect(
      bookingsService.cancelBooking(pupilId, booking.id, beforeStart),
    ).rejects.toThrow('ledger unavailable');
    expect((await bookingsService.getBooking(pupilId, booking.id)).status).toBe(
      'CONFIRMED',
    );
  });

  it('records the refund only once even when called twice', async () => {
    await walletService.holdEscrow(pupilId, 'bkg-x', 5);

    const first = await walletService.refundEscrow(pupilId, 'bkg-x', 5);
    const second = await walletService.refundEscrow(pupilId, 'bkg-x', 5);

    expect(first.refunded).toBe(true);
    expect(second.refunded).toBe(false);
    expect(await walletService.getBalance(pupilId)).toMatchObject({
      tokenBalance: 10,
      heldTokens: 0,
    });
  });

  it('is exposed by the controller for the signed-in user', async () => {
    const controller = new BookingsController(bookingsService);
    const booking = await pendingBooking('2999-01-01T10:00:00.000Z');

    await expect(
      controller.cancelBooking({ userId: pupilId, role: 'USER' }, booking.id),
    ).resolves.toMatchObject({ status: 'CANCELLED' });
  });
});
