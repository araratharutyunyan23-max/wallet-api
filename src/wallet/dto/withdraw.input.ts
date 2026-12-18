import { Field, InputType, Int } from '@nestjs/graphql';
import { Money } from '../../common/money.scalar.js';
import { Prisma } from '../../generated/prisma/client.js';

@InputType()
export class WithdrawInput {
  @Field(() => Int)
  accountId!: number;

  @Field(() => Money)
  amount!: Prisma.Decimal;
}
