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
import type {
  Booking,
  Dispute,
  NewBookingDto,
  NewDisputeDto,
  NewRatingDto,
  Rating,
} from './bookings.types';

@Controller('bookings')
@UseGuards(BearerAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}
  @Get() listBookings(@CurrentUser() user: AuthenticatedUser): Booking[] {
    return this.bookingsService.listBookings(user.userId);
  }
  @Post() @HttpCode(HttpStatus.CREATED) createBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: NewBookingDto,
  ): Booking {
    return this.bookingsService.createBooking(user.userId, body);
  }
  @Get(':bookingId') getBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
  ): Booking {
    return this.bookingsService.getBooking(user.userId, bookingId);
  }
  @Post(':bookingId/confirm') @HttpCode(HttpStatus.OK) confirmBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
  ): Promise<Booking> {
    return this.bookingsService.confirmBooking(user.userId, bookingId);
  }
  @Post(':bookingId/cancel') @HttpCode(HttpStatus.OK) cancelBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
  ): Promise<Booking> {
    return this.bookingsService.cancelBooking(user.userId, bookingId);
  }
  @Post(':bookingId/disputes') @HttpCode(HttpStatus.CREATED) openDispute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Body() body: NewDisputeDto,
  ): Promise<Dispute> {
    return this.bookingsService.openDispute(user.userId, bookingId, body);
  }
  @Post(':bookingId/ratings') @HttpCode(HttpStatus.CREATED) rateBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Body() body: NewRatingDto,
  ): Rating {
    return this.bookingsService.rateBooking(user.userId, bookingId, body);
  }
}
