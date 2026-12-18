import { describe, expect, it } from '@jest/globals';
import { Kind } from 'graphql';
import { Money, parseMoney } from '../../src/common/money.scalar.js';
import { Prisma } from '../../src/generated/prisma/client.js';

describe('Money', () => {
  it('serializes with exactly two decimals', () => {
    expect(Money.serialize(new Prisma.Decimal('2500.1'))).toBe('2500.10');
    expect(Money.serialize(new Prisma.Decimal('-19.89'))).toBe('-19.89');
    expect(Money.serialize('0')).toBe('0.00');
  });

  it('adds up cents exactly', () => {
    const sum = parseMoney('0.10').plus(parseMoney('0.20'));
    expect(Money.serialize(sum)).toBe('0.30');
  });

  it('parses strings from variables', () => {
    expect(Money.parseValue('10.5').toFixed(2)).toBe('10.50');
  });

  it('rejects numbers in variables', () => {
    expect(() => Money.parseValue(10.5)).toThrow('must be passed as a string');
  });

  it('accepts number literals in the query text', () => {
    const literal = { kind: Kind.FLOAT, value: '12.25' } as const;
    expect(Money.parseLiteral(literal).toFixed(2)).toBe('12.25');
  });

  it.each(['1.005', '1e3', '', ' 1', 'abc', '12345678901234567'])(
    'rejects %p',
    (value) => {
      expect(() => parseMoney(value)).toThrow('Invalid amount');
    },
  );
});
