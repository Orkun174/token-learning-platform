import { Module } from '@nestjs/common';
import { LedgerStore } from './ledger.store';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  controllers: [WalletController],
  providers: [LedgerStore, WalletService],
  exports: [WalletService],
})
export class WalletModule {}
