import { Module } from '@nestjs/common';
import { UsersStoreModule } from '../users/users-store.module';
import { WalletModule } from '../wallet/wallet.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { createGithubOAuth, GithubOAuth } from './github-oauth';
import { createProviderVerifier, ProviderVerifier } from './provider-verifier';

@Module({
  imports: [WalletModule, UsersStoreModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    // AUTH_PROVIDER_MODE picks the real Google/GitHub check or the local stub.
    { provide: ProviderVerifier, useFactory: () => createProviderVerifier() },
    { provide: GithubOAuth, useFactory: () => createGithubOAuth() },
  ],
  exports: [AuthService],
})
export class AuthModule {}
