import { Module } from '@nestjs/common';
import { repositoryProvider } from '../database/repository-provider';
import { LEDGER_REPOSITORY, type LedgerRepository } from './ledger.repository';
import { LedgerStore } from './ledger.store';
import { PrismaLedgerRepository } from './prisma-ledger.repository';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  controllers: [WalletController],
  providers: [
    repositoryProvider<LedgerRepository>(
      LEDGER_REPOSITORY,
      () => new LedgerStore(),
      (prisma) => new PrismaLedgerRepository(prisma),
    ),
    WalletService,
  ],
  exports: [WalletService],
})
export class WalletModule {}
