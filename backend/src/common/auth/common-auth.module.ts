import { Global, Module } from '@nestjs/common';
import { AdminRoleGuard } from './admin-role.guard';
import { AuthTokenService } from './auth-token.service';
import { BearerAuthGuard } from './bearer-auth.guard';

@Global()
@Module({
  providers: [AuthTokenService, BearerAuthGuard, AdminRoleGuard],
  exports: [AuthTokenService, BearerAuthGuard, AdminRoleGuard],
})
export class CommonAuthModule {}
