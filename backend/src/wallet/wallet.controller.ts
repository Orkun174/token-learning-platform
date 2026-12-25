import { Controller, Get, HttpStatus, Query, UseGuards } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { ProblemException } from '../common/problem.exception';
import { DEFAULT_TRANSACTIONS_LIMIT, WalletService } from './wallet.service';
import type { LedgerEntryDto, WalletBalance } from './wallet.types';

@Controller('wallet')
@UseGuards(BearerAuthGuard)
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('balance')
  getBalance(@CurrentUser() user: AuthenticatedUser): Promise<WalletBalance> {
    return this.walletService.getBalance(user.userId);
  }

  @Get('transactions')
  async listTransactions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') rawLimit?: string,
  ): Promise<LedgerEntryDto[]> {
    const limit = this.parseLimit(rawLimit);
    return await this.walletService.listTransactions(user.userId, limit);
  }

  private parseLimit(rawLimit?: string): number {
    if (rawLimit === undefined) {
      return DEFAULT_TRANSACTIONS_LIMIT;
    }
    if (!/^-?\d+$/.test(rawLimit.trim())) {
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
