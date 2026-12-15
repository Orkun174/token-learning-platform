import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminDisputesController } from './admin-disputes.controller';
import { DisputesController } from './disputes.controller';
import {
  DISPUTES_REPOSITORY,
  InMemoryDisputesRepository,
} from './disputes.repository';
import { DisputesService } from './disputes.service';

@Module({
  imports: [BookingsModule, AuditModule],
  controllers: [DisputesController, AdminDisputesController],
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
