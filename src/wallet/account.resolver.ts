import {
  Args,
  Context,
  Int,
  Parent,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Money } from '../common/money.scalar.js';
import { Account } from './models/account.model.js';
import { Transaction } from './models/transaction.model.js';
import { InvalidOperationError } from './wallet.errors.js';
import type { Loaders } from './wallet.loaders.js';

const MAX_TRANSACTIONS = 100;

@Resolver(() => Account)
export class AccountResolver {
  @ResolveField(() => Money)
  async balance(
    @Parent() account: Account,
    @Context('loaders') loaders: Loaders,
  ) {
    const { balance } = await loaders.balances.load(account.id);
    return balance;
  }

  @ResolveField(() => Money, { description: 'Balance minus funds on hold' })
  async available(
    @Parent() account: Account,
    @Context('loaders') loaders: Loaders,
  ) {
    const { available } = await loaders.balances.load(account.id);
    return available;
  }

  @ResolveField(() => [Transaction], {
    description: 'Newest first, any status',
  })
  transactions(
    @Parent() account: Account,
    @Args('limit', { type: () => Int, defaultValue: 50 }) limit: number,
    @Context('loaders') loaders: Loaders,
  ) {
    if (limit < 1 || limit > MAX_TRANSACTIONS) {
      throw new InvalidOperationError(
        `limit must be between 1 and ${MAX_TRANSACTIONS}`,
      );
    }
    return loaders.transactions(limit).load(account.id);
  }
}
