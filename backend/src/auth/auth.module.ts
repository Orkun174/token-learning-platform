import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { createProviderVerifier, ProviderVerifier } from './provider-verifier';
import { repositoryProvider } from '../database/repository-provider';
import {
  InMemoryUsersRepository,
  PrismaUsersRepository,
  USERS_REPOSITORY,
  type UsersRepository,
} from './users.repository';

@Module({
  imports: [WalletModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    repositoryProvider<UsersRepository>(
      USERS_REPOSITORY,
      () => new InMemoryUsersRepository(),
      (prisma) => new PrismaUsersRepository(prisma),
    ),
    // AUTH_PROVIDER_MODE picks the real Google/GitHub check or the local stub.
    { provide: ProviderVerifier, useFactory: () => createProviderVerifier() },
  ],
  exports: [AuthService, USERS_REPOSITORY],
})
export class AuthModule {}
