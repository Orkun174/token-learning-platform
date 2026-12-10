import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { BookingsService } from './bookings.service';
import type { Booking, NewBookingDto } from './bookings.types';

@Controller('bookings')
@UseGuards(BearerAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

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
