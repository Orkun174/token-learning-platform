import { Inject, Injectable } from '@nestjs/common';
import {
  AUDIT_LOG_REPOSITORY,
  type AuditLogRepository,
} from './audit.repository';
import type { AuditLogEntry, CreateAuditLogInput } from './audit.types';

@Injectable()
export class AuditService {
  constructor(
    @Inject(AUDIT_LOG_REPOSITORY)
    private readonly auditRepo: AuditLogRepository,
  ) {}

  record(input: CreateAuditLogInput): AuditLogEntry {
    return this.auditRepo.append(input);
  }

  listAll(): AuditLogEntry[] {
    return this.auditRepo.listAll();
  }
}
