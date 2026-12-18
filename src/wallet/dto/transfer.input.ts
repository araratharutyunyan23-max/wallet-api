import { Field, InputType, Int } from '@nestjs/graphql';
import { Money } from '../../common/money.scalar.js';
import { Prisma } from '../../generated/prisma/client.js';

@InputType()
export class TransferInput {
  @Field(() => Int)
  fromAccountId!: number;

  @Field(() => Int)
  toAccountId!: number;

  @Field(() => Money)
  amount!: Prisma.Decimal;
}
