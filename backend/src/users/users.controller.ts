import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import type { AuthenticatedUser } from '../common/auth/auth-token.service';
import { BearerAuthGuard, CurrentUser } from '../common/auth/bearer-auth.guard';
import { parseProfileUpdate } from './profile-validation';
import { UsersService, type UserProfile } from './users.service';

@Controller('users')
@UseGuards(BearerAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async getMyProfile(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<UserProfile> {
    return await this.usersService.getProfile(user.userId);
  }

  @Patch('me')
  async updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: unknown,
  ): Promise<UserProfile> {
    return await this.usersService.updateProfile(
      user.userId,
      parseProfileUpdate(body ?? {}),
    );
  }
}
