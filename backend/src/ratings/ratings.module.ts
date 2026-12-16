import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { RatingsController } from './ratings.controller';
import {
  InMemoryRatingsRepository,
  RATINGS_REPOSITORY,
} from './ratings.repository';
import { RatingsService } from './ratings.service';

@Module({
  imports: [BookingsModule],
  controllers: [RatingsController],
  providers: [
    {
      provide: RATINGS_REPOSITORY,
      useClass: InMemoryRatingsRepository,
    },
    RatingsService,
  ],
  exports: [RatingsService],
})
export class RatingsModule {}
