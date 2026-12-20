import { Module } from '@nestjs/common';
import { UsersStoreModule } from '../users/users-store.module';
import { WalletModule } from '../wallet/wallet.module';
import { AuthController } from './auth.controller';
import { ADMIN_IDENTITIES, readAdminIdentities } from './admin-identities';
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
    // ADMIN_IDENTITIES lists the accounts that sign in as administrators.
    { provide: ADMIN_IDENTITIES, useFactory: () => readAdminIdentities() },
  ],
  exports: [AuthService],
})
export class AuthModule {}
