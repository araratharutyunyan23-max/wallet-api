import {
  Args,
  Context,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Account } from './models/account.model.js';
import { MonthlyStats } from './models/monthly-stats.model.js';
import { User } from './models/user.model.js';
import type { Loaders } from './wallet.loaders.js';
import { WalletRepository } from './wallet.repository.js';

@Resolver(() => User)
export class UserResolver {
  constructor(private readonly wallet: WalletRepository) {}

  @Query(() => User, {
    nullable: true,
    description: 'Exact, case-sensitive match on the name',
  })
  user(@Args('name') name: string) {
    return this.wallet.findUserByName(name);
  }

  @ResolveField(() => [Account])
  accounts(@Parent() user: User, @Context('loaders') loaders: Loaders) {
    return loaders.accounts.load(user.id);
  }

  @ResolveField(() => [MonthlyStats], {
    description: 'One entry per UTC month and currency',
  })
  monthlyStats(@Parent() user: User, @Context('loaders') loaders: Loaders) {
    return loaders.monthlyStats.load(user.id);
  }
}
