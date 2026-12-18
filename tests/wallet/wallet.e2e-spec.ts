import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { execFileSync } from 'node:child_process';
import { AppModule } from '../../src/app.module.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

interface GqlResponse<T> {
  data?: T;
  errors?: { message: string; extensions?: { code?: string } }[];
}

let db: StartedPostgreSqlContainer;
const apps: INestApplication[] = [];
const urls: string[] = [];

async function gql<T>(
  query: string,
  variables: Record<string, unknown> = {},
  instance = 0,
): Promise<GqlResponse<T>> {
  const res = await fetch(urls[instance % urls.length], {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return (await res.json()) as GqlResponse<T>;
}

type Op = { id: number };

function withdraw(accountId: number, amount: string, instance = 0) {
  return gql<{ withdraw: Op }>(
    `mutation($accountId: Int!, $amount: Money!) {
      withdraw(input: { accountId: $accountId, amount: $amount }) { id }
    }`,
    { accountId, amount },
    instance,
  );
}

function transfer(from: number, to: number, amount: string, instance = 0) {
  return gql<{ transfer: Op }>(
    `mutation($from: Int!, $to: Int!, $amount: Money!) {
      transfer(input: { fromAccountId: $from, toAccountId: $to, amount: $amount }) { id }
    }`,
    { from, to, amount },
    instance,
  );
}

function deposit(accountId: number, amount: string) {
  return gql<{ deposit: Op }>(
    `mutation($accountId: Int!, $amount: Money!) {
      deposit(input: { accountId: $accountId, amount: $amount }) { id }
    }`,
    { accountId, amount },
  );
}

async function balances(name: string) {
  const res = await gql<{
    user: { accounts: { id: number; balance: string; available: string }[] };
  }>(
    `query($name: String!) {
      user(name: $name) { accounts { id balance available } }
    }`,
    { name },
  );
  return Object.fromEntries(
    res.data!.user.accounts.map((a) => [a.id, [a.balance, a.available]]),
  );
}

const errorCode = (res: GqlResponse<unknown>) =>
  res.errors?.[0]?.extensions?.code;

beforeAll(async () => {
  db = await new PostgreSqlContainer('postgres:19-alpine').start();
  process.env.DATABASE_URL = db.getConnectionUri();
  execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], {
    env: process.env,
    stdio: 'ignore',
  });

  // Two instances with their own connection pools, like the two replicas.
  for (let i = 0; i < 2; i++) {
    const app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    apps.push(app);
    urls.push(`${await app.getUrl()}/graphql`);
  }
}, 120_000);

afterAll(async () => {
  await Promise.all(apps.map((app) => app.close()));
  await db?.stop();
});

describe('user query', () => {
  const query = `query($name: String!) {
    user(name: $name) {
      name
      accounts { id currency balance available transactions { amount } }
      monthlyStats { month currency income expense count }
    }
  }`;

  type UserResult = {
    user: {
      name: string;
      accounts: {
        id: number;
        currency: string;
        balance: string;
        available: string;
        transactions: { amount: string }[];
      }[];
      monthlyStats: unknown[];
    };
  };

  const stats = (rows: [string, string, string, string, number][]) =>
    rows.map(([month, currency, income, expense, count]) => ({
      month,
      currency,
      income,
      expense,
      count,
    }));

  it('Alice', async () => {
    const { data } = await gql<UserResult>(query, { name: 'Alice' });
    const accounts = data!.user.accounts.map((a) => [
      a.id,
      a.currency,
      a.balance,
      a.available,
      a.transactions.length,
    ]);
    expect(accounts).toEqual([
      [101, 'USD', '5723.68', '5423.68', 30],
      [102, 'USD', '501.23', '301.23', 4],
      [103, 'EUR', '972.62', '972.62', 8],
      [104, 'GBP', '0.00', '0.00', 0],
    ]);
    expect(data!.user.monthlyStats).toEqual(
      stats([
        ['2025-12', 'USD', '2500.10', '0.00', 1],
        ['2026-01', 'USD', '2500.40', '215.66', 7],
        ['2026-02', 'EUR', '1012.00', '59.97', 4],
        ['2026-02', 'USD', '76.78', '1062.34', 10],
        ['2026-03', 'EUR', '0.70', '-19.89', 3],
        ['2026-03', 'USD', '2500.10', '64.50', 2],
        ['2026-12', 'USD', '0.00', '9.97', 1],
      ]),
    );
  });

  it('Bob', async () => {
    const { data } = await gql<UserResult>(query, { name: 'Bob' });
    expect(
      data!.user.accounts.map((a) => [a.id, a.balance, a.available]),
    ).toEqual([
      [201, '620.57', '560.57'],
      [202, '309.40', '309.40'],
      [203, '150.00', '116.67'],
    ]);
    expect(data!.user.monthlyStats).toEqual(
      stats([
        ['2026-01', 'USD', '1800.00', '250.00', 2],
        ['2026-02', 'EUR', '460.00', '0.00', 1],
        ['2026-02', 'USD', '125.00', '575.25', 3],
        ['2026-03', 'EUR', '0.10', '0.70', 2],
        ['2026-03', 'USD', '10.00', '489.18', 6],
        ['2026-04', 'USD', '0.00', '0.00', 2],
      ]),
    );
  });

  it('Charlie', async () => {
    const { data } = await gql<UserResult>(query, { name: 'Charlie' });
    expect(
      data!.user.accounts.map((a) => [a.id, a.balance, a.available]),
    ).toEqual([
      [301, '1047.23', '1047.23'],
      [302, '0.00', '0.00'],
    ]);
    expect(data!.user.monthlyStats).toEqual(
      stats([
        ['2026-01', 'USD', '1250.00', '77.77', 3],
        ['2026-02', 'USD', '0.00', '245.00', 2],
        ['2026-03', 'USD', '0.00', '-120.00', 1],
      ]),
    );
  });

  it('matches the name exactly', async () => {
    const res = await gql<{
      lower: { name: string } | null;
      missing: { name: string } | null;
      nul: { name: string } | null;
    }>(`{
      lower: user(name: "alice") { name }
      missing: user(name: "Alice ") { name }
      nul: user(name: "Al\\u0000ice") { name }
    }`);
    expect(res.errors).toBeUndefined();
    expect(res.data).toEqual({
      lower: { name: 'alice' },
      missing: null,
      nul: null,
    });
  });

  it('lists transactions newest first and honours the limit', async () => {
    const res = await gql<{
      user: { accounts: { transactions: { id: number; status: string }[] }[] };
    }>(`{
      user(name: "Alice") { accounts { transactions(limit: 3) { id status } } }
    }`);
    expect(res.data!.user.accounts[0].transactions).toEqual([
      { id: 29, status: 'COMPLETED' },
      { id: 32, status: 'HELD' },
      { id: 31, status: 'COMPLETED' },
    ]);
  });
});

describe('mutations', () => {
  it('gives the first new transaction an id after the seed', async () => {
    const res = await deposit(104, '100.00');
    expect(res.errors).toBeUndefined();
    expect(res.data!.deposit.id).toBe(71);
  });

  it('does not let a withdrawal spend money on hold', async () => {
    // 102 has 501.23, of which 200.00 is held by transaction 32
    expect(errorCode(await withdraw(102, '301.24'))).toBe('INSUFFICIENT_FUNDS');
    expect((await withdraw(102, '301.23')).errors).toBeUndefined();
    expect((await balances('Alice'))[102]).toEqual(['200.00', '0.00']);
  });

  it('rejects bad transfers', async () => {
    expect(errorCode(await transfer(101, 103, '1.00'))).toBe(
      'CURRENCY_MISMATCH',
    );
    expect(errorCode(await transfer(101, 101, '1.00'))).toBe('BAD_USER_INPUT');
    expect(errorCode(await transfer(101, 999, '1.00'))).toBe(
      'ACCOUNT_NOT_FOUND',
    );
    expect(errorCode(await transfer(999, 101, '1.00'))).toBe(
      'ACCOUNT_NOT_FOUND',
    );
    expect(errorCode(await transfer(101, 102, '0'))).toBe('BAD_USER_INPUT');
    expect(errorCode(await transfer(101, 102, '-5.00'))).toBe('BAD_USER_INPUT');
    expect(errorCode(await transfer(101, 102, '1.001'))).toBe('BAD_USER_INPUT');
  });

  it('never overdraws with parallel withdrawals on both instances', async () => {
    // 104 holds 100.00 after the first test
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => withdraw(104, '10.00', i)),
    );

    const succeeded = results.filter((r) => !r.errors).length;
    const rejected = results.filter(
      (r) => errorCode(r) === 'INSUFFICIENT_FUNDS',
    ).length;
    expect([succeeded, rejected]).toEqual([10, 20]);
    expect((await balances('Alice'))[104]).toEqual(['0.00', '0.00']);
  });

  it('handles transfers in opposite directions at the same time', async () => {
    const before = await balances('Bob');
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        i % 2 ? transfer(202, 203, '1.00', i) : transfer(203, 202, '1.00', i),
      ),
    );

    expect(results.filter((r) => r.errors)).toEqual([]);
    expect(await balances('Bob')).toEqual(before);
  });

  it('asks to try again when the account stays locked', async () => {
    let locked!: () => void;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const holder = apps[0].get(PrismaService).$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM accounts WHERE id = 301 FOR UPDATE`;
        locked();
        await tx.$executeRaw`SELECT pg_sleep(3)`;
      },
      { timeout: 10_000 },
    );
    await lockTaken;

    expect(errorCode(await withdraw(301, '1.00', 1))).toBe('TRY_AGAIN');
    await holder;
    expect((await balances('Charlie'))[301]).toEqual(['1047.23', '1047.23']);
  }, 10_000);
});

describe('monthly stats', () => {
  it('lowers income when an incoming payment is reversed', async () => {
    // Bob sends 100.00 of his January salary (transaction 40) back
    await apps[0].get(PrismaService).transaction.create({
      data: {
        accountFromId: 201,
        accountToId: 701,
        amount: '100.00',
        status: 'COMPLETED',
        parentId: 40,
        createdAt: new Date('2026-01-20T00:00:00Z'),
      },
    });

    const res = await gql<{ user: { monthlyStats: unknown[] } }>(`{
      user(name: "Bob") { monthlyStats { month currency income expense count } }
    }`);
    expect(res.data!.user.monthlyStats[0]).toEqual({
      month: '2026-01',
      currency: 'USD',
      income: '1700.00',
      expense: '250.00',
      count: 3,
    });
  });
});
