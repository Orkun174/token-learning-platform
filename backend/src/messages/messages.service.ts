import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import {
  MESSAGES_REPOSITORY,
  type MessagesRepository,
} from './messages.repository';
import type { Message, NewMessageDto } from './messages.types';

export const MAX_MESSAGE_LENGTH = 2000;
export const DEFAULT_MESSAGES_LIMIT = 20;
export const MIN_MESSAGES_LIMIT = 1;
export const MAX_MESSAGES_LIMIT = 100;

@Injectable()
export class MessagesService {
  constructor(
    private readonly bookingsService: BookingsService,
    @Inject(MESSAGES_REPOSITORY)
    private readonly messagesRepo: MessagesRepository,
  ) {}

  async listMessages(
    userId: string,
    bookingId: string,
    limit: number = DEFAULT_MESSAGES_LIMIT,
  ): Promise<Message[]> {
    if (
      !Number.isInteger(limit) ||
      limit < MIN_MESSAGES_LIMIT ||
      limit > MAX_MESSAGES_LIMIT
    ) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `limit must be an integer between ${MIN_MESSAGES_LIMIT} and ${MAX_MESSAGES_LIMIT}`,
      );
    }
    const booking = await this.bookingsService.getBooking(userId, bookingId);
    return this.messagesRepo.listByBookingId(booking.id, limit);
  }

  async sendMessage(
    senderId: string,
    bookingId: string,
    body: NewMessageDto,
  ): Promise<Message> {
    if (!body || typeof body !== 'object') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'Request body must be a JSON object',
      );
    }
    const { text } = body;
    if (typeof text !== 'string') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'text must be a non-empty string',
      );
    }
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'text must be a non-empty string',
      );
    }
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `text must be at most ${MAX_MESSAGE_LENGTH} characters`,
      );
    }
    const booking = await this.bookingsService.getBooking(senderId, bookingId);
    return this.messagesRepo.save({
      bookingId: booking.id,
      senderId,
      text: trimmed,
      createdAt: new Date().toISOString(),
    });
  }
}
