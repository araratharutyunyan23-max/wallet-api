# Decisions

Why this project is built the way it is, in the owner's own words. Each
`<!-- OWNER: ... -->` block is for you to replace with your answer.


## Money type

Chosen: `NUMERIC(18, 2)` in the database, `Prisma.Decimal` in code, a `Money`
scalar serialized as a string with two decimals (`prisma/schema.prisma`,
`src/common/money.scalar.ts`).

<!-- OWNER: which type you store and return amounts as, and why; what the
README output would look like with the other option -->


## Primary keys and seed data

Chosen: `SERIAL` ids kept; a migration moves the sequences past the seeded
ids (`prisma/migrations/20261218081255_fix_id_sequences`).

<!-- OWNER: what happens on the first insert after the seed, and how you
handled it -->


## Balance and available

Chosen: balance is completed incoming minus completed outgoing; available is
balance minus outgoing `HELD` rows that have no `COMPLETED` or `FAILED`
child (`WalletRepository.balances` in `src/wallet/wallet.repository.ts`).

<!-- OWNER: which transactions count towards balance and towards available
(statuses, holds, parent_id), with an example from the data -->


## Monthly stats

Chosen: completed transactions by UTC month and currency, without transfers
between the user's own accounts; a refund or chargeback counts against the
category of the transaction it reverses, in the month it happens; a
conversion through FX Desk is an expense in one currency and income in the
other (`WalletRepository.monthlyStats` in `src/wallet/wallet.repository.ts`).

<!-- OWNER: how months are cut (time zone), what counts as income and
expense (own-account transfers, refunds, chargebacks), and what you do about
accounts in different currencies -->


## Mutations and concurrency

Chosen: each withdrawal or transfer is one database transaction:
`SELECT ... FOR NO KEY UPDATE` on the debited account with a `lock_timeout`,
then the available check, then the insert; a deposit only checks that the
account exists (`src/wallet/wallet.service.ts`).

<!-- OWNER: what stops two concurrent withdrawals or transfers from
overdrawing an account when the app runs in two replicas -->


## Nested data in GraphQL

Chosen: field resolvers backed by per-request DataLoaders, one SQL statement
per loader however many accounts there are; the README query without
transactions makes four: the user, their accounts, balances and monthly
stats (`src/wallet/*.resolver.ts`, `src/wallet/wallet.loaders.ts`).

<!-- OWNER: how user -> accounts -> transactions / monthlyStats are loaded,
and what queries hit the database for the README query (without
transactions) -->


## Database initialization

Chosen: a one-off `migrate` service runs `prisma migrate deploy`; the app
replicas start only after it exits successfully; the demo data stays a
migration, as in the template (`docker-compose.yml`, `migrate` stage in
`Dockerfile`).

<!-- OWNER: how and where migrations run, what happens when two replicas
start at the same time, and how you would make them run exactly once -->


## Dockerfile

Chosen: multi-stage build; the final image has production dependencies and
`dist` and runs as `node`: about 340 MB unpacked, 97 MB compressed, healthy
about a second after start (`Dockerfile`).

<!-- OWNER: what ends up in the final image and why; its size and start
time -->


## Template conventions

Chosen: skills rewritten to describe the code as it is, `decisions` kept
unchanged (`.claude/skills`, `AGENTS.md`).

<!-- OWNER: which conventions from .claude/skills you kept, changed or
removed, and why -->


## What I delegated

Chosen: _not decided yet_

<!-- OWNER: what you wrote or decided yourself, what you delegated to a
tool, and how you checked the result -->


## User lookup

Chosen: exact, case-sensitive match on `name`, which is now unique
(`prisma/migrations/20261218081356_add_wallet_indexes`).

<!-- OWNER: why this and not the alternatives, in your own words -->


## Ledger constraints

Chosen: rows referenced by transactions can't be deleted; CHECKs on positive
amounts and on transfers to the same account
(`prisma/migrations/20261218081354_tighten_transaction_constraints`).

<!-- OWNER: why this and not the alternatives, in your own words -->


## Errors

Chosen: expected failures are `GraphQLError`s with `extensions.code`,
`TRY_AGAIN` included for a debit that timed out waiting
(`src/wallet/wallet.errors.ts`); anything else reaches the client as
"Internal server error" and is logged once (`src/app.module.ts`,
`src/common/graphql-exception.filter.ts`).

<!-- OWNER: why this and not the alternatives, in your own words -->


## Authentication

Chosen: none; anyone who reaches the API can move money between any
accounts, and the Sandbox and introspection stay on in production
(`README.md`, `src/app.module.ts`).

<!-- OWNER: why this and not the alternatives, in your own words -->
