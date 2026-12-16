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
import { MessagesService } from './messages.service';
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
  ): Message[] {
    let limit: number | undefined;
    if (rawLimit !== undefined) {
      if (typeof rawLimit !== 'string' || rawLimit.trim() === '') {
        throw new ProblemException(
          HttpStatus.BAD_REQUEST,
          'Invalid request',
          'VALIDATION_ERROR',
          'limit must be a positive integer',
        );
      }
      const parsed = Number(rawLimit);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new ProblemException(
          HttpStatus.BAD_REQUEST,
          'Invalid request',
          'VALIDATION_ERROR',
          'limit must be a positive integer',
        );
      }
      limit = parsed;
    }
    return this.messagesService.listMessages(user.userId, bookingId, limit);
  }

  @Post(':bookingId/messages')
  @HttpCode(HttpStatus.CREATED)
  sendBookingMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Body() body: NewMessageDto,
  ): Message {
    return this.messagesService.sendMessage(user.userId, bookingId, body);
  }
}
