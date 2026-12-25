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
import { DisputesService } from './disputes.service';
import type { Dispute, NewDisputeDto } from './disputes.types';

@Controller('bookings')
@UseGuards(BearerAuthGuard)
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  /** US-13: `POST /bookings/{bookingId}/disputes` (openDispute in openapi.yaml). */
  @Post(':bookingId/disputes')
  @HttpCode(HttpStatus.CREATED)
  openDispute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId') bookingId: string,
    @Body() body: NewDisputeDto,
  ): Promise<Dispute> {
    return this.disputesService.openDispute(user.userId, bookingId, body);
  }
}
