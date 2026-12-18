import { Module } from '@nestjs/common';
import { AccountResolver } from './account.resolver.js';
import { UserResolver } from './user.resolver.js';
import { WalletLoaders } from './wallet.loaders.js';
import { WalletRepository } from './wallet.repository.js';

@Module({
  providers: [WalletRepository, WalletLoaders, UserResolver, AccountResolver],
  exports: [WalletLoaders],
})
export class WalletModule {}
