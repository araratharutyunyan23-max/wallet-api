import { Field, Int, ObjectType } from '@nestjs/graphql';
import { Money } from '../../common/money.scalar.js';
import { Prisma } from '../../generated/prisma/client.js';

@ObjectType()
export class MonthlyStats {
  @Field({ description: 'Calendar month in UTC, YYYY-MM' })
  month!: string;

  @Field()
  currency!: string;

  @Field(() => Money, { description: 'Received minus reversals' })
  income!: Prisma.Decimal;

  @Field(() => Money, { description: 'Spent minus refunds and chargebacks' })
  expense!: Prisma.Decimal;

  @Field(() => Int)
  count!: number;
}
