import { Module } from '@nestjs/common';
import { RatingsStoreModule } from '../ratings/ratings-store.module';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

@Module({
  imports: [RatingsStoreModule],
  controllers: [LessonsController],
  providers: [LessonsService],
  exports: [LessonsService],
})
export class LessonsModule {}
