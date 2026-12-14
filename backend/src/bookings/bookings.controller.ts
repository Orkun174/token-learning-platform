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
import { BookingsService } from './bookings.service';
import {
  BOOKING_STATUSES,
  type Booking,
  type BookingStatus,
  type NewBookingDto,
} from './bookings.types';

const VALID_BOOKING_STATUSES: ReadonlySet<string> = new Set(BOOKING_STATUSES);

@Controller('bookings')
@UseGuards(BearerAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  listBookings(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') rawStatus?: unknown,
  ): Booking[] {
    if (rawStatus === undefined) {
      return this.bookingsService.listBookings(user.userId);
    }

    if (typeof rawStatus !== 'string') {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'status must be given once',
      );
    }

    const trimmed = rawStatus.trim();
    if (trimmed === '') {
      return this.bookingsService.listBookings(user.userId);
    }

    if (!VALID_BOOKING_STATUSES.has(trimmed)) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `status must be one of ${BOOKING_STATUSES.join(', ')}`,
      );
    }

    return this.bookingsService.listBookings(
      user.userId,
      trimmed as BookingStatus,
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: NewBookingDto,
  ): Booking {
    return this.bookingsService.createBooking(user.userId, body);
  }

  @Get(':bookingId')
  getBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
  ): Booking {
    return this.bookingsService.getBooking(user.userId, bookingId);
  }

  @Post(':bookingId/confirm')
  @HttpCode(HttpStatus.OK)
  confirmBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
  ): Promise<Booking> {
    return this.bookingsService.confirmBooking(user.userId, bookingId);
  }

  /** US-11: `POST /bookings/{bookingId}/cancel` (cancelBooking in openapi.yaml). */
  @Post(':bookingId/cancel')
  @HttpCode(HttpStatus.OK)
  cancelBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
  ): Promise<Booking> {
    return this.bookingsService.cancelBooking(user.userId, bookingId);
  }
}
