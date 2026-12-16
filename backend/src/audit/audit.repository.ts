import { Injectable } from '@nestjs/common';
import type { AuditLogEntry, CreateAuditLogInput } from './audit.types';

export const AUDIT_LOG_REPOSITORY = Symbol('AUDIT_LOG_REPOSITORY');

export interface AuditLogRepository {
  append(input: CreateAuditLogInput): AuditLogEntry;
  listAll(): AuditLogEntry[];
}

/**
 * Append-only audit log repository (C4 Level 3, BR-03).
 */
@Injectable()
export class InMemoryAuditLogRepository implements AuditLogRepository {
  private readonly entries: AuditLogEntry[] = [];
  private counter = 0;

  append(input: CreateAuditLogInput): AuditLogEntry {
    this.counter += 1;
    const entry: AuditLogEntry = Object.freeze({
      id: `aud-${this.counter}`,
      action: input.action,
      actorType: input.actorType,
      actorId: input.actorId,
      targetType: input.targetType,
      targetId: input.targetId,
      ...(input.details !== undefined ? { details: input.details } : {}),
      createdAt: input.createdAt ?? new Date().toISOString(),
    });
    this.entries.push(entry);
    return { ...entry };
  }

  listAll(): AuditLogEntry[] {
    return this.entries.map((entry) => ({ ...entry }));
  }
}
