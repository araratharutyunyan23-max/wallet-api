import { Field, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import { Money } from '../../common/money.scalar.js';
import { Prisma, TransactionStatus } from '../../generated/prisma/client.js';

registerEnumType(TransactionStatus, { name: 'TransactionStatus' });

@ObjectType()
export class Transaction {
  @Field(() => Int)
  id!: number;

  @Field(() => Int, { nullable: true, description: 'Empty for deposits' })
  fromAccountId!: number | null;

  @Field(() => Int, { nullable: true, description: 'Empty for withdrawals' })
  toAccountId!: number | null;

  @Field(() => Money)
  amount!: Prisma.Decimal;

  @Field(() => TransactionStatus)
  status!: TransactionStatus;

  @Field(() => Int, {
    nullable: true,
    description: 'Hold this row settles, or the transaction it reverses',
  })
  parentId!: number | null;

  @Field()
  createdAt!: Date;
}
