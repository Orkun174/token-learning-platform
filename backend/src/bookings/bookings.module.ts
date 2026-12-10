import { Module } from '@nestjs/common';
import { LessonsModule } from '../lessons/lessons.module';
import { WalletModule } from '../wallet/wallet.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { LessonCompletionScheduler } from './lesson-completion.scheduler';

@Module({
  imports: [LessonsModule, WalletModule],
  controllers: [BookingsController],
  providers: [
    BookingsService,
    // US-12: the interval comes from AUTO_COMPLETE_INTERVAL_SECONDS.
    {
      provide: LessonCompletionScheduler,
      useFactory: (bookingsService: BookingsService) =>
        new LessonCompletionScheduler(bookingsService),
      inject: [BookingsService],
    },
  ],
  exports: [BookingsService],
})
export class BookingsModule {}
