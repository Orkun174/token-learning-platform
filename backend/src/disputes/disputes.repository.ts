import { Injectable } from '@nestjs/common';
import type { Dispute } from './disputes.types';

export const DISPUTES_REPOSITORY = Symbol('DISPUTES_REPOSITORY');

export interface DisputesRepository {
  findByBookingId(bookingId: string): Dispute | undefined;
  findById(disputeId: string): Dispute | undefined;
  save(input: Omit<Dispute, 'id'>): Dispute;
  listAll(): Dispute[];
}

@Injectable()
export class InMemoryDisputesRepository implements DisputesRepository {
  private readonly disputesById = new Map<string, Dispute>();
  private readonly disputeIdByBookingId = new Map<string, string>();
  private counter = 0;

  findByBookingId(bookingId: string): Dispute | undefined {
    const id = this.disputeIdByBookingId.get(bookingId);
    return id ? this.findById(id) : undefined;
  }

  findById(disputeId: string): Dispute | undefined {
    const dispute = this.disputesById.get(disputeId);
    return dispute ? { ...dispute } : undefined;
  }

  save(input: Omit<Dispute, 'id'>): Dispute {
    this.counter += 1;
    const dispute: Dispute = {
      id: `dsp-${this.counter}`,
      ...input,
    };
    this.disputesById.set(dispute.id, dispute);
    this.disputeIdByBookingId.set(dispute.bookingId, dispute.id);
    return { ...dispute };
  }

  listAll(): Dispute[] {
    return [...this.disputesById.values()].map((item) => ({ ...item }));
  }
}
