import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { DepositInput } from './dto/deposit.input.js';
import { TransferInput } from './dto/transfer.input.js';
import { WithdrawInput } from './dto/withdraw.input.js';
import { Transaction } from './models/transaction.model.js';
import { WalletService } from './wallet.service.js';

@Resolver(() => Transaction)
export class TransactionResolver {
  constructor(private readonly wallet: WalletService) {}

  @Mutation(() => Transaction)
  deposit(@Args('input') input: DepositInput) {
    return this.wallet.deposit(input.accountId, input.amount);
  }

  @Mutation(() => Transaction)
  withdraw(@Args('input') input: WithdrawInput) {
    return this.wallet.withdraw(input.accountId, input.amount);
  }

  @Mutation(() => Transaction)
  transfer(@Args('input') input: TransferInput) {
    return this.wallet.transfer(
      input.fromAccountId,
      input.toAccountId,
      input.amount,
    );
  }
}
