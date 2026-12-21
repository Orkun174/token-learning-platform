import { BookingsService } from '../bookings/bookings.service';
import { LessonsService } from '../lessons/lessons.service';
import { LedgerStore } from '../wallet/ledger.store';
import { WalletService } from '../wallet/wallet.service';
import { DisputesController } from './disputes.controller';
import { InMemoryDisputesRepository } from './disputes.repository';
import { DisputesService } from './disputes.service';

describe('DisputesController (US-13)', () => {
  it('delegates openDispute to DisputesService', async () => {
    const lessonsService = new LessonsService();
    const walletService = new WalletService(new LedgerStore());
    const bookingsService = new BookingsService(lessonsService, walletService);
    const disputesService = new DisputesService(
      bookingsService,
      new InMemoryDisputesRepository(),
    );
    const controller = new DisputesController(disputesService);

    await lessonsService.registerLesson({
      id: 'lsn-1',
      educatorId: 'edu-1',
      subject: 'Algorithms',
      level: 'BEGINNER',
      durationMinutes: 60,
      price: 5,
    });
    await walletService.grantWelcomeBalance('pupil-1', 10);

    const booking = await bookingsService.createBooking('pupil-1', {
      lessonId: 'lsn-1',
      startsAt: new Date(Date.now() + 250).toISOString(),
    });
    await bookingsService.confirmBooking('edu-1', booking.id);
    await new Promise((resolve) => setTimeout(resolve, 300));

    const dispute = await controller.openDispute(
      { userId: 'pupil-1', role: 'USER' },
      booking.id,
      { reason: 'EDUCATOR_ABSENT' },
    );

    expect(dispute).toMatchObject({
      bookingId: booking.id,
      reason: 'EDUCATOR_ABSENT',
      status: 'OPEN',
    });
  });
});
