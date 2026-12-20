import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { RatingsService } from './ratings.service';
import type { NewRatingDto, Rating } from './ratings.types';

@Controller('bookings')
@UseGuards(BearerAuthGuard)
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  /** US-17: `POST /bookings/{bookingId}/ratings` (rateBooking in openapi.yaml). */
  @Post(':bookingId/ratings')
  @HttpCode(HttpStatus.CREATED)
  rateBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Body() body: NewRatingDto,
  ): Promise<Rating> {
    return this.ratingsService.rateBooking(user.userId, bookingId, body);
  }
}
