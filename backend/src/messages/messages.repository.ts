import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Message } from './messages.types';

export const MESSAGES_REPOSITORY = Symbol('MESSAGES_REPOSITORY');

export interface MessagesRepository {
  save(message: Omit<Message, 'id'>): Promise<Message>;
  /** The newest `limit` messages of a booking, oldest first. */
  listByBookingId(bookingId: string, limit?: number): Promise<Message[]>;
}

@Injectable()
export class InMemoryMessagesRepository implements MessagesRepository {
  private readonly messagesByBooking = new Map<string, Message[]>();
  private counter = 0;

  save(input: Omit<Message, 'id'>): Promise<Message> {
    this.counter += 1;
    const message: Message = { id: `msg-${this.counter}`, ...input };
    const list = this.messagesByBooking.get(message.bookingId) ?? [];
    list.push(message);
    this.messagesByBooking.set(message.bookingId, list);
    return Promise.resolve({ ...message });
  }

  listByBookingId(bookingId: string, limit?: number): Promise<Message[]> {
    const list = (this.messagesByBooking.get(bookingId) ?? []).map((m) => ({
      ...m,
    }));
    return Promise.resolve(limit !== undefined ? list.slice(-limit) : list);
  }
}

type MessageRow = {
  id: string;
  bookingId: string;
  senderId: string;
  text: string;
  createdAt: Date;
};

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    bookingId: row.bookingId,
    senderId: row.senderId,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PrismaMessagesRepository implements MessagesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async save(input: Omit<Message, 'id'>): Promise<Message> {
    const row = await this.prisma.db.message.create({
      data: {
        id: randomUUID(),
        bookingId: input.bookingId,
        senderId: input.senderId,
        text: input.text,
        createdAt: new Date(input.createdAt),
      },
    });
    return toMessage(row);
  }

  async listByBookingId(bookingId: string, limit?: number): Promise<Message[]> {
    const rows = await this.prisma.db.message.findMany({
      where: { bookingId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(limit !== undefined ? { take: limit } : {}),
    });
    return rows.reverse().map(toMessage);
  }
}
