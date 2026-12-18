---
name: wallet
description: Wallet domain conventions: amounts, balance checks, locking and caching. Use when implementing deposit, withdrawal or transfer mutations, computing balance or available, or touching anything that reads or writes money.
---

# Wallet

## Amounts

- `NUMERIC(18, 2)` in the database, `Prisma.Decimal` in TypeScript, the
  `Money` scalar (a string with two decimals) in GraphQL. An amount is
  never converted to `number`.
- Inputs have at most two decimals; mutations also require them to be
  greater than zero.

## Balance and available

- balance: completed incoming minus completed outgoing.
- available: balance minus outgoing `HELD` rows that have no `COMPLETED`
  or `FAILED` child (`parent_id`). Incoming holds are not money yet.
- Both come from SQL over `transactions` on every read. There is no
  in-memory cache: each replica would keep its own stale copy.

## Mutations

- A debit is one database transaction: lock the debited account row with
  `SELECT ... FOR NO KEY UPDATE`, compute available in a separate
  statement after that, insert the row. No checks outside the lock and
  no locks in process memory: requests for one account reach both
  replicas.
- `FOR NO KEY UPDATE` rather than `FOR UPDATE`: the foreign key check on
  insert takes `FOR KEY SHARE` on the other account, which conflicts with
  `FOR UPDATE` and deadlocks transfers going in opposite directions.
- The lock wait is capped with `lock_timeout`. A lock or pool timeout
  becomes `TRY_AGAIN`: nothing was written and the client may retry.
- Transfers only between accounts in the same currency.
