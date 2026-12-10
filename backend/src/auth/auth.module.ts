import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { createProviderVerifier, ProviderVerifier } from './provider-verifier';

@Module({
  imports: [WalletModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    // AUTH_PROVIDER_MODE picks the real Google/GitHub check or the local stub.
    { provide: ProviderVerifier, useFactory: () => createProviderVerifier() },
  ],
  exports: [AuthService],
})
export class AuthModule {}
