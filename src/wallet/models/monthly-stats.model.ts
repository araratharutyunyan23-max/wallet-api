import { Field, Int, ObjectType } from '@nestjs/graphql';
import { Money } from '../../common/money.scalar.js';
import { Prisma } from '../../generated/prisma/client.js';

@ObjectType()
export class MonthlyStats {
  @Field({ description: 'Calendar month in UTC, YYYY-MM' })
  month!: string;

  @Field({ description: 'Amounts in different currencies are never added up' })
  currency!: string;

  @Field(() => Money)
  income!: Prisma.Decimal;

  @Field(() => Money, { description: 'Spending minus refunds and chargebacks' })
  expense!: Prisma.Decimal;

  @Field(() => Int)
  count!: number;
}
