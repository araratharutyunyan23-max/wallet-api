import { GraphQLError, GraphQLScalarType, Kind } from 'graphql';
import { Prisma } from '../generated/prisma/client.js';

// Same limits as NUMERIC(18, 2) in the database.
const MONEY_PATTERN = /^-?\d{1,16}(\.\d{1,2})?$/;

export function parseMoney(value: string): Prisma.Decimal {
  if (!MONEY_PATTERN.test(value)) {
    throw new GraphQLError(
      `Invalid amount "${value}": expected a number with at most 2 decimal places`,
      { extensions: { code: 'BAD_USER_INPUT' } },
    );
  }
  return new Prisma.Decimal(value);
}

export const Money = new GraphQLScalarType<Prisma.Decimal, string>({
  name: 'Money',
  description:
    'Amount with two decimal places. Sent as a string so it is never rounded by a float, e.g. "1250.00".',
  serialize(value) {
    return new Prisma.Decimal(
      value as Prisma.Decimal | string | number,
    ).toFixed(2);
  },
  parseValue(value) {
    if (typeof value !== 'string') {
      throw new GraphQLError('Money must be passed as a string, e.g. "10.50"', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return parseMoney(value);
  },
  parseLiteral(ast) {
    // Inline literals keep their original text, so numbers are safe here.
    if (
      ast.kind === Kind.STRING ||
      ast.kind === Kind.INT ||
      ast.kind === Kind.FLOAT
    ) {
      return parseMoney(ast.value);
    }
    throw new GraphQLError('Money must be a string or a number literal', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  },
});
