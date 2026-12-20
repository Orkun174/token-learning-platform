export type ActorType = 'USER' | 'ADMIN' | 'SYSTEM';

/** Matches `components.schemas.AuditLogEntry` in openapi.yaml. */
export interface AuditLogEntry {
  id: string;
  action: string;
  actorType: ActorType;
  actorId: string | null;
  targetType: string;
  targetId: string;
  details?: string;
  createdAt: string;
}

export interface CreateAuditLogInput {
  action: string;
  actorType: ActorType;
  actorId: string | null;
  targetType: string;
  targetId: string;
  details?: string;
  createdAt?: string;
}
