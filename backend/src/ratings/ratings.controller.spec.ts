import { BookingsService } from '../bookings/bookings.service';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { RatingsController } from './ratings.controller';
import { InMemoryRatingsRepository } from './ratings.repository';
import { RatingsService } from './ratings.service';

describe('RatingsController (US-17)', () => {
  it('delegates rating creation to RatingsService', async () => {
    const lessonsService = new LessonsService();
    const walletService = new WalletService(new LedgerStore());
    const bookingsService = new BookingsService(lessonsService, walletService);
    const ratingsService = new RatingsService(
      bookingsService,
      new InMemoryRatingsRepository(),
    );
    const controller = new RatingsController(ratingsService);

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId: 'edu-1',
      subject: 'Physics',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 5,
    });
    await walletService.grantWelcomeBalance('pupil-1', 10);

    const booking = await bookingsService.createBooking('pupil-1', {
      lessonId: 'lsn-1',
      startsAt: '2099-12-20T10:00:00.000Z',
    });
    await bookingsService.confirmBooking('edu-1', booking.id);
    await bookingsService.completeDueBookings(
      new Date('2099-12-22T12:00:00.000Z'),
    );

    const rating = await controller.rateBooking(
      { userId: 'pupil-1', role: 'USER' },
      booking.id,
      { score: 5, comment: 'Great lesson' },
    );

    expect(rating).toMatchObject({
      bookingId: booking.id,
      raterId: 'pupil-1',
      rateeId: 'edu-1',
      score: 5,
      comment: 'Great lesson',
    });
  });
});
