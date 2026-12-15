import { Module } from '@nestjs/common';
import {
  AUDIT_LOG_REPOSITORY,
  InMemoryAuditLogRepository,
} from './audit.repository';
import { AuditService } from './audit.service';

@Module({
  providers: [
    {
      provide: AUDIT_LOG_REPOSITORY,
      useClass: InMemoryAuditLogRepository,
    },
    AuditService,
  ],
  exports: [AuditService, AUDIT_LOG_REPOSITORY],
})
export class AuditModule {}
