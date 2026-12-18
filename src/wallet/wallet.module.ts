import { Module } from '@nestjs/common';
import { AccountResolver } from './account.resolver.js';
import { TransactionResolver } from './transaction.resolver.js';
import { UserResolver } from './user.resolver.js';
import { WalletLoaders } from './wallet.loaders.js';
import { WalletRepository } from './wallet.repository.js';
import { WalletService } from './wallet.service.js';

@Module({
  providers: [
    WalletRepository,
    WalletService,
    WalletLoaders,
    UserResolver,
    AccountResolver,
    TransactionResolver,
  ],
  exports: [WalletLoaders],
})
export class WalletModule {}
