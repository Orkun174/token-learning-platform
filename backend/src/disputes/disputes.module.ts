import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { DisputesController } from './disputes.controller';
import {
  DISPUTES_REPOSITORY,
  InMemoryDisputesRepository,
} from './disputes.repository';
import { DisputesService } from './disputes.service';

@Module({
  imports: [BookingsModule],
  controllers: [DisputesController],
  providers: [
    {
      provide: DISPUTES_REPOSITORY,
      useClass: InMemoryDisputesRepository,
    },
    DisputesService,
  ],
  exports: [DisputesService, DISPUTES_REPOSITORY],
})
export class DisputesModule {}
