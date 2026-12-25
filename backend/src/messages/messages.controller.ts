import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { ProblemException } from '../common/problem.exception';
import {
  DEFAULT_MESSAGES_LIMIT,
  MAX_MESSAGES_LIMIT,
  MIN_MESSAGES_LIMIT,
  MessagesService,
} from './messages.service';
import type { Message, NewMessageDto } from './messages.types';

@Controller('bookings')
@UseGuards(BearerAuthGuard)
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get(':bookingId/messages')
  listBookingMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Query('limit') rawLimit?: unknown,
  ): Promise<Message[]> {
    return this.messagesService.listMessages(
      user.userId,
      bookingId,
      this.parseLimit(rawLimit),
    );
  }

  @Post(':bookingId/messages')
  @HttpCode(HttpStatus.CREATED)
  sendBookingMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Body() body: NewMessageDto,
  ): Promise<Message> {
    return this.messagesService.sendMessage(user.userId, bookingId, body);
  }

  private parseLimit(rawLimit?: unknown): number {
    if (rawLimit === undefined) return DEFAULT_MESSAGES_LIMIT;
    if (typeof rawLimit !== 'string' || !/^-?\d+$/.test(rawLimit.trim())) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `limit must be an integer between ${MIN_MESSAGES_LIMIT} and ${MAX_MESSAGES_LIMIT}`,
      );
    }
    return Number.parseInt(rawLimit.trim(), 10);
  }
}
