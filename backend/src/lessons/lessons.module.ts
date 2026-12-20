import { Module } from '@nestjs/common';
import { repositoryProvider } from '../database/repository-provider';
import { RatingsStoreModule } from '../ratings/ratings-store.module';
import { UsersStoreModule } from '../users/users-store.module';
import { LessonsController } from './lessons.controller';
import {
  InMemoryLessonsRepository,
  LESSONS_REPOSITORY,
  PrismaLessonsRepository,
  type LessonsRepository,
} from './lessons.repository';
import { LessonsService } from './lessons.service';

@Module({
  imports: [RatingsStoreModule, UsersStoreModule],
  controllers: [LessonsController],
  providers: [
    repositoryProvider<LessonsRepository>(
      LESSONS_REPOSITORY,
      () => new InMemoryLessonsRepository(),
      (prisma) => new PrismaLessonsRepository(prisma),
    ),
    LessonsService,
  ],
  exports: [LessonsService],
})
export class LessonsModule {}
