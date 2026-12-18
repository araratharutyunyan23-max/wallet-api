import { Injectable } from '@nestjs/common';
import DataLoader from 'dataloader';
import { Account } from './models/account.model.js';
import { MonthlyStats } from './models/monthly-stats.model.js';
import { Transaction } from './models/transaction.model.js';
import { Balance, WalletRepository } from './wallet.repository.js';

// Created per request (see the GraphQL context in AppModule), so the cache
// never outlives one query.
@Injectable()
export class WalletLoaders {
  constructor(private readonly wallet: WalletRepository) {}

  create() {
    const transactionsByLimit = new Map<
      number,
      DataLoader<number, Transaction[]>
    >();

    return {
      accounts: new DataLoader<number, Account[]>(async (userIds) => {
        const byUser = await this.wallet.accountsByUser(userIds);
        return userIds.map((id) => byUser.get(id) ?? []);
      }),

      balances: new DataLoader<number, Balance>(async (accountIds) => {
        const byAccount = await this.wallet.balances(accountIds);
        return accountIds.map(
          (id) => byAccount.get(id) ?? new Error(`Account ${id} not found`),
        );
      }),

      monthlyStats: new DataLoader<number, MonthlyStats[]>(async (userIds) => {
        const byUser = await this.wallet.monthlyStats(userIds);
        return userIds.map((id) => byUser.get(id) ?? []);
      }),

      transactions: (limit: number) => {
        let loader = transactionsByLimit.get(limit);
        if (!loader) {
          loader = new DataLoader(async (accountIds) => {
            const byAccount = await this.wallet.transactions(accountIds, limit);
            return accountIds.map((id) => byAccount.get(id) ?? []);
          });
          transactionsByLimit.set(limit, loader);
        }
        return loader;
      },
    };
  }
}

export type Loaders = ReturnType<WalletLoaders['create']>;
