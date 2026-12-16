import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { BookingsService } from '../bookings/bookings.service';
import { ProblemException } from '../common/problem.exception';
import {
  MESSAGES_REPOSITORY,
  type MessagesRepository,
} from './messages.repository';
import type { Message, NewMessageDto } from './messages.types';

export const MAX_MESSAGE_LENGTH = 2000;

@Injectable()
export class MessagesService {
  constructor(
    private readonly bookingsService: BookingsService,
    @Inject(MESSAGES_REPOSITORY)
    private readonly messagesRepo: MessagesRepository,
  ) {}

  listMessages(userId: string, bookingId: string, limit?: number): Message[] {
    const booking = this.bookingsService.getBooking(userId, bookingId);
    return this.messagesRepo.listByBookingId(booking.id, limit);
  }

  sendMessage(
    senderId: string,
    bookingId: string,
    body: NewMessageDto,
  ): Message {
    if (!body || typeof body !== 'object') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'Request body must be a JSON object',
      );
    }
    const { text } = body;
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'text must be a non-empty string',
      );
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `text must be at most ${MAX_MESSAGE_LENGTH} characters`,
      );
    }
    const booking = this.bookingsService.getBooking(senderId, bookingId);
    return this.messagesRepo.save({
      bookingId: booking.id,
      senderId,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    });
  }
}
