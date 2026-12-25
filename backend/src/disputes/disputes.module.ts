import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminDisputesController } from './admin-disputes.controller';
import { DisputesController } from './disputes.controller';
import { repositoryProvider } from '../database/repository-provider';
import {
  DISPUTES_REPOSITORY,
  InMemoryDisputesRepository,
  PrismaDisputesRepository,
  type DisputesRepository,
} from './disputes.repository';
import { DisputesService } from './disputes.service';

@Module({
  imports: [BookingsModule, AuditModule],
  controllers: [DisputesController, AdminDisputesController],
  providers: [
    repositoryProvider<DisputesRepository>(
      DISPUTES_REPOSITORY,
      () => new InMemoryDisputesRepository(),
      (prisma) => new PrismaDisputesRepository(prisma),
    ),
    DisputesService,
  ],
  exports: [DisputesService, DISPUTES_REPOSITORY],
})
export class DisputesModule {}
