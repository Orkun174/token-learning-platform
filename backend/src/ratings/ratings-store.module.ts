import { Module } from '@nestjs/common';
import { repositoryProvider } from '../database/repository-provider';
import { RatingsSummaryService } from './ratings-summary.service';
import {
  InMemoryRatingsRepository,
  PrismaRatingsRepository,
  RATINGS_REPOSITORY,
  type RatingsRepository,
} from './ratings.repository';

@Module({
  providers: [
    repositoryProvider<RatingsRepository>(
      RATINGS_REPOSITORY,
      () => new InMemoryRatingsRepository(),
      (prisma) => new PrismaRatingsRepository(prisma),
    ),
    RatingsSummaryService,
  ],
  exports: [RATINGS_REPOSITORY, RatingsSummaryService],
})
export class RatingsStoreModule {}
