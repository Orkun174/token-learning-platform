import { Injectable } from '@nestjs/common';
import type { Message } from './messages.types';

export const MESSAGES_REPOSITORY = Symbol('MESSAGES_REPOSITORY');

export interface MessagesRepository {
  save(message: Omit<Message, 'id'>): Message;
  listByBookingId(bookingId: string, limit?: number): Message[];
}

@Injectable()
export class InMemoryMessagesRepository implements MessagesRepository {
  private readonly messagesByBooking = new Map<string, Message[]>();
  private counter = 0;

  save(input: Omit<Message, 'id'>): Message {
    this.counter += 1;
    const message: Message = { id: `msg-${this.counter}`, ...input };
    const list = this.messagesByBooking.get(message.bookingId) ?? [];
    list.push(message);
    this.messagesByBooking.set(message.bookingId, list);
    return { ...message };
  }

  listByBookingId(bookingId: string, limit?: number): Message[] {
    const list = (this.messagesByBooking.get(bookingId) ?? []).map((m) => ({
      ...m,
    }));
    return limit !== undefined ? list.slice(0, limit) : list;
  }
}
