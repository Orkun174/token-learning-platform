import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type {
  ActorType,
  AuditLogEntry,
  CreateAuditLogInput,
} from './audit.types';

export const AUDIT_LOG_REPOSITORY = Symbol('AUDIT_LOG_REPOSITORY');

export interface AuditLogRepository {
  append(input: CreateAuditLogInput): Promise<AuditLogEntry>;
  /** Every entry, oldest first. */
  listAll(): Promise<AuditLogEntry[]>;
}

/**
 * Append-only audit log repository (C4 Level 3, BR-03).
 */
@Injectable()
export class InMemoryAuditLogRepository implements AuditLogRepository {
  private readonly entries: AuditLogEntry[] = [];
  private counter = 0;

  append(input: CreateAuditLogInput): Promise<AuditLogEntry> {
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
    return Promise.resolve({ ...entry });
  }

  listAll(): Promise<AuditLogEntry[]> {
    return Promise.resolve(this.entries.map((entry) => ({ ...entry })));
  }
}

type AuditRow = {
  id: string;
  action: string;
  actorType: string;
  actorId: string | null;
  targetType: string;
  targetId: string;
  details: unknown;
  createdAt: Date;
};

function toEntry(row: AuditRow): AuditLogEntry {
  return {
    id: row.id,
    action: row.action,
    actorType: row.actorType as ActorType,
    actorId: row.actorId,
    targetType: row.targetType,
    targetId: row.targetId,
    ...(typeof row.details === 'string' ? { details: row.details } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

/** PostgreSQL audit log; a trigger rejects UPDATE and DELETE on audit_logs. */
export class PrismaAuditLogRepository implements AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async append(input: CreateAuditLogInput): Promise<AuditLogEntry> {
    const row = await this.prisma.db.auditLog.create({
      data: {
        id: randomUUID(),
        action: input.action,
        actorType: input.actorType,
        actorId: input.actorId,
        targetType: input.targetType,
        targetId: input.targetId,
        // `details` is a jsonb column; the text is stored as a JSON string.
        ...(input.details !== undefined ? { details: input.details } : {}),
        createdAt: input.createdAt ? new Date(input.createdAt) : new Date(),
      },
    });
    return toEntry(row);
  }

  async listAll(): Promise<AuditLogEntry[]> {
    const rows = await this.prisma.db.auditLog.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toEntry);
  }
}
