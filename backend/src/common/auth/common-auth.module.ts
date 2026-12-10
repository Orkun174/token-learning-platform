import { Global, Module } from '@nestjs/common';
import { AuthTokenService } from './auth-token.service';
import { BearerAuthGuard } from './bearer-auth.guard';

@Global()
@Module({
  providers: [AuthTokenService, BearerAuthGuard],
  exports: [AuthTokenService, BearerAuthGuard],
})
export class CommonAuthModule {}
