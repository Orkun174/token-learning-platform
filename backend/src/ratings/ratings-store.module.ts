import { Module } from '@nestjs/common';
import { RatingsSummaryService } from './ratings-summary.service';
import {
  InMemoryRatingsRepository,
  RATINGS_REPOSITORY,
} from './ratings.repository';

@Module({
  providers: [
    {
      provide: RATINGS_REPOSITORY,
      useClass: InMemoryRatingsRepository,
    },
    RatingsSummaryService,
  ],
  exports: [RATINGS_REPOSITORY, RatingsSummaryService],
})
export class RatingsStoreModule {}
