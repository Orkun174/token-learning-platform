import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type {
  Dispute,
  DisputeDecision,
  DisputeReason,
  DisputeStatus,
} from './disputes.types';

export const DISPUTES_REPOSITORY = Symbol('DISPUTES_REPOSITORY');

export interface DisputesRepository {
  findByBookingId(bookingId: string): Promise<Dispute | undefined>;
  findById(disputeId: string): Promise<Dispute | undefined>;
  /** Reads the dispute and, with PostgreSQL, locks its row until the transaction ends. */
  findByIdForUpdate(disputeId: string): Promise<Dispute | undefined>;
  save(input: Omit<Dispute, 'id'>): Promise<Dispute>;
  /** Saves the resolution; `resolvedBy` is the administrator who decided. */
  update(dispute: Dispute, resolvedBy?: string): Promise<Dispute>;
  /** Disputes oldest first, optionally only one status. */
  list(filters: { status?: DisputeStatus; limit: number }): Promise<Dispute[]>;
}

@Injectable()
export class InMemoryDisputesRepository implements DisputesRepository {
  private readonly disputesById = new Map<string, Dispute>();
  private readonly disputeIdByBookingId = new Map<string, string>();
  private counter = 0;

  findByBookingId(bookingId: string): Promise<Dispute | undefined> {
    const id = this.disputeIdByBookingId.get(bookingId);
    return id ? this.findById(id) : Promise.resolve(undefined);
  }

  findById(disputeId: string): Promise<Dispute | undefined> {
    const dispute = this.disputesById.get(disputeId);
    return Promise.resolve(dispute ? this.clone(dispute) : undefined);
  }

  findByIdForUpdate(disputeId: string): Promise<Dispute | undefined> {
    return this.findById(disputeId);
  }

  save(input: Omit<Dispute, 'id'>): Promise<Dispute> {
    this.counter += 1;
    const dispute: Dispute = { id: `dsp-${this.counter}`, ...input };
    this.disputesById.set(dispute.id, this.clone(dispute));
    this.disputeIdByBookingId.set(dispute.bookingId, dispute.id);
    return Promise.resolve(this.clone(dispute));
  }

  update(dispute: Dispute): Promise<Dispute> {
    const stored = this.clone(dispute);
    this.disputesById.set(stored.id, stored);
    return Promise.resolve(this.clone(stored));
  }

  list(filters: { status?: DisputeStatus; limit: number }): Promise<Dispute[]> {
    const matches = [...this.disputesById.values()]
      .filter(
        (d) => filters.status === undefined || d.status === filters.status,
      )
      .sort((a, b) => {
        const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      })
      .slice(0, filters.limit)
      .map((d) => this.clone(d));
    return Promise.resolve(matches);
  }

  private clone(dispute: Dispute): Dispute {
    return {
      ...dispute,
      resolution: dispute.resolution ? { ...dispute.resolution } : null,
    };
  }
}

type DisputeRow = {
  id: string;
  bookingId: string;
  reason: string;
  details: string | null;
  status: string;
  decision: string | null;
  note: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
};

function toDispute(row: DisputeRow): Dispute {
  return {
    id: row.id,
    bookingId: row.bookingId,
    reason: row.reason as DisputeReason,
    status: row.status as DisputeStatus,
    ...(row.details !== null ? { details: row.details } : {}),
    resolution:
      row.decision !== null
        ? {
            decision: row.decision as DisputeDecision,
            ...(row.note !== null ? { note: row.note } : {}),
          }
        : null,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
  };
}

export class PrismaDisputesRepository implements DisputesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByBookingId(bookingId: string): Promise<Dispute | undefined> {
    const row = await this.prisma.db.dispute.findUnique({
      where: { bookingId },
    });
    return row ? toDispute(row) : undefined;
  }

  async findById(disputeId: string): Promise<Dispute | undefined> {
    const row = await this.prisma.db.dispute.findUnique({
      where: { id: disputeId },
    });
    return row ? toDispute(row) : undefined;
  }

  async findByIdForUpdate(disputeId: string): Promise<Dispute | undefined> {
    await this.prisma.db.$queryRaw`
      SELECT id FROM disputes WHERE id = ${disputeId} FOR UPDATE`;
    return this.findById(disputeId);
  }

  async save(input: Omit<Dispute, 'id'>): Promise<Dispute> {
    const row = await this.prisma.db.dispute.create({
      data: {
        id: randomUUID(),
        bookingId: input.bookingId,
        reason: input.reason,
        details: input.details ?? null,
        status: input.status,
        decision: input.resolution?.decision ?? null,
        note: input.resolution?.note ?? null,
        createdAt: new Date(input.createdAt),
        resolvedAt: input.resolvedAt ? new Date(input.resolvedAt) : null,
      },
    });
    return toDispute(row);
  }

  async update(dispute: Dispute, resolvedBy?: string): Promise<Dispute> {
    const row = await this.prisma.db.dispute.update({
      where: { id: dispute.id },
      data: {
        status: dispute.status,
        decision: dispute.resolution?.decision ?? null,
        note: dispute.resolution?.note ?? null,
        resolvedAt: dispute.resolvedAt ? new Date(dispute.resolvedAt) : null,
        ...(resolvedBy !== undefined ? { resolvedBy } : {}),
      },
    });
    return toDispute(row);
  }

  async list(filters: {
    status?: DisputeStatus;
    limit: number;
  }): Promise<Dispute[]> {
    const rows = await this.prisma.db.dispute.findMany({
      where: filters.status !== undefined ? { status: filters.status } : {},
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: filters.limit,
    });
    return rows.map(toDispute);
  }
}
