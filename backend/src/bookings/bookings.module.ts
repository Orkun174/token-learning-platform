import { Module } from '@nestjs/common';
import { repositoryProvider } from '../database/repository-provider';
import { LessonsModule } from '../lessons/lessons.module';
import { WalletModule } from '../wallet/wallet.module';
import { BookingsController } from './bookings.controller';
import {
  BOOKINGS_REPOSITORY,
  InMemoryBookingsRepository,
  PrismaBookingsRepository,
  type BookingsRepository,
} from './bookings.repository';
import { BookingsService } from './bookings.service';

@Module({
  imports: [LessonsModule, WalletModule],
  controllers: [BookingsController],
  providers: [
    repositoryProvider<BookingsRepository>(
      BOOKINGS_REPOSITORY,
      () => new InMemoryBookingsRepository(),
      (prisma) => new PrismaBookingsRepository(prisma),
    ),
    BookingsService,
  ],
  exports: [BookingsService],
})
export class BookingsModule {}
