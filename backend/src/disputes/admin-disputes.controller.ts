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
import { AdminRoleGuard } from '../common/auth/admin-role.guard';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { ProblemException } from '../common/problem.exception';
import { DEFAULT_DISPUTES_LIMIT, DisputesService } from './disputes.service';
import {
  DISPUTE_STATUSES,
  type Dispute,
  type DisputeStatus,
  type ResolveDisputeDto,
} from './disputes.types';

const VALID_DISPUTE_STATUSES: ReadonlySet<string> = new Set(DISPUTE_STATUSES);

@Controller('admin/disputes')
@UseGuards(BearerAuthGuard, AdminRoleGuard)
export class AdminDisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  /** US-14: `GET /admin/disputes` (listDisputes in openapi.yaml). */
  @Get()
  async listDisputes(
    @Query('status') rawStatus?: unknown,
    @Query('limit') rawLimit?: unknown,
  ): Promise<Dispute[]> {
    const status = this.parseStatus(rawStatus);
    const limit = this.parseLimit(rawLimit);
    return await this.disputesService.listDisputes({ status, limit });
  }

  /** US-14: `POST /admin/disputes/{disputeId}/resolution` (resolveDispute in openapi.yaml). */
  @Post(':disputeId/resolution')
  @HttpCode(HttpStatus.OK)
  resolveDispute(
    @CurrentUser() user: AuthenticatedUser,
    @Param('disputeId') disputeId: string,
    @Body() body: ResolveDisputeDto,
  ): Promise<Dispute> {
    return this.disputesService.resolveDispute(user.userId, disputeId, body);
  }

  private parseStatus(rawStatus?: unknown): DisputeStatus | undefined {
    if (rawStatus === undefined) {
      return undefined;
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
      return undefined;
    }
    if (!VALID_DISPUTE_STATUSES.has(trimmed)) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        `status must be one of ${DISPUTE_STATUSES.join(', ')}`,
      );
    }
    return trimmed as DisputeStatus;
  }

  private parseLimit(rawLimit?: unknown): number {
    if (rawLimit === undefined) {
      return DEFAULT_DISPUTES_LIMIT;
    }
    if (typeof rawLimit !== 'string' || !/^-?\d+$/.test(rawLimit.trim())) {
      throw new ProblemException(
        HttpStatus.BAD_REQUEST,
        'Invalid request',
        'VALIDATION_ERROR',
        'limit must be an integer between 1 and 100',
      );
    }
    return Number.parseInt(rawLimit.trim(), 10);
  }
}
