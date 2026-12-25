import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { RatingsController } from './ratings.controller';
import { RatingsStoreModule } from './ratings-store.module';
import { RatingsService } from './ratings.service';

@Module({
  imports: [RatingsStoreModule, BookingsModule],
  controllers: [RatingsController],
  providers: [RatingsService],
  exports: [RatingsService, RatingsStoreModule],
})
export class RatingsModule {}
