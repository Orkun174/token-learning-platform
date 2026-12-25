import { Module } from '@nestjs/common';
import { repositoryProvider } from '../database/repository-provider';
import {
  AUDIT_LOG_REPOSITORY,
  InMemoryAuditLogRepository,
  PrismaAuditLogRepository,
  type AuditLogRepository,
} from './audit.repository';
import { AuditService } from './audit.service';

@Module({
  providers: [
    repositoryProvider<AuditLogRepository>(
      AUDIT_LOG_REPOSITORY,
      () => new InMemoryAuditLogRepository(),
      (prisma) => new PrismaAuditLogRepository(prisma),
    ),
    AuditService,
  ],
  exports: [AuditService, AUDIT_LOG_REPOSITORY],
})
export class AuditModule {}
