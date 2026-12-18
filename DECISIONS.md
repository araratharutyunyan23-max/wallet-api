# Decisions

The transaction and account IDs below refer to the seed data in
`prisma/migrations/20261201132417_data/migration.sql`.


## Money type

Chosen: `NUMERIC(18, 2)` in the database, `Prisma.Decimal` in code, a `Money`
scalar serialized as a string with two decimals (`prisma/schema.prisma`,
`src/common/money.scalar.ts`).

I kept amounts in decimal form because the two seed deposits of `0.10`
and `0.20` add up to `0.30000000000000004` as JavaScript numbers.
Returning a GraphQL `Float` would also change the README output from
`"amount": "2500.10"` to `"amount": 2500.1`. Integer cents would work too,
but each client would have to know the scale. I'd revisit the fixed two
decimals if we added a currency with three fractional digits.


## Primary keys and seed data

Chosen: `SERIAL` ids kept; a migration moves the sequences past the seeded
ids (`prisma/migrations/20261218081255_fix_id_sequences`).

The seed supplies explicit IDs, so PostgreSQL never calls `nextval`.
The first deposit would try to insert transaction 1, which already exists.
I kept the IDs because other rows refer to them and added a migration that
calls `setval` with `MAX(id) + 1` and `false` for each sequence. The next
call returns that exact value, so the first new transaction gets ID 71.
If the seed generated its own IDs, I could drop this extra step.


## Balance and available

Chosen: balance is completed incoming minus completed outgoing; available is
balance minus outgoing `HELD` rows that have no `COMPLETED` or `FAILED`
child (`WalletRepository.balances` in `src/wallet/wallet.repository.ts`).

I count only `COMPLETED` credits and debits in `balance`, since a failed
payment moves no money and an incoming hold might never settle.
For `available` I also subtract open outgoing holds so the same funds
cannot be spent twice. On Alice's account 101, payment 24 points to hold
23 through `parent_id`, so the final debit of 64.50 USD closes the full
80.00 USD hold. Transaction 26 failed and released hold 25, leaving
only hold 22 to reduce the spendable amount from 5723.68 to 5423.68 USD.
If a merchant could capture the same hold several times, I'd track the
remaining reservation explicitly.


## Monthly stats

Chosen: completed transactions by UTC month and currency, without transfers
between the user's own accounts; a refund or chargeback counts against the
category of the transaction it reverses, in the month it happens; a
conversion through FX Desk is an expense in one currency and income in the
other (`WalletRepository.monthlyStats` in `src/wallet/wallet.repository.ts`).

I chose UTC because the seed mixes offsets, so transaction 11 at 23:30
on January 31 in UTC−05:00 falls in February. I count completed payments
in as income and payments out as expense. A transfer between my own
accounts changes neither total and doesn't increase `count`. For refunds
and chargebacks I follow `parent_id` back to the original category and
adjust it in the month of the reversal, so Bob's April transactions 52
and 53 count twice but net to zero expense. I keep the USD spent and EUR
received through FX Desk in separate totals because there's no agreed
rate for converting them to one reporting currency.


## Mutations and concurrency

Chosen: withdrawals and transfers lock the source account with
`SELECT ... FOR NO KEY UPDATE`, check available funds and record the debit
in one database transaction. A deposit checks that the amount is positive
and the account exists, without taking an explicit row lock
(`src/wallet/wallet.service.ts`).

Two requests for the same account can land on different replicas, so a
lock in Node would let both spend the same balance. A withdrawal or
transfer locks the source row with `FOR NO KEY UPDATE`, reads `available`
in a separate statement and inserts the debit in the same transaction.
At `READ COMMITTED` the next debit sees the previous one as soon as it
acquires the lock and runs that second statement. I chose this lock over
`FOR UPDATE` so foreign key checks on the receiving account can proceed
during transfers in opposite directions. If the two-second lock timeout
became common, I'd measure how long the balance query holds up each debit
before considering a stored balance.


## Nested data in GraphQL

Chosen: field resolvers backed by per-request DataLoaders, one SQL statement
per loader however many accounts there are; the README query without
transactions makes four: the user, their accounts, balances and monthly
stats (`src/wallet/*.resolver.ts`, `src/wallet/wallet.loaders.ts`).

The user resolver looks up the name, then field resolvers use DataLoaders
created for that request. Loading everything with Prisma `include` would
fetch the entire history even for a balance query. Without `transactions`,
the README query runs four SQL statements to get the user, their accounts,
the balances for all those accounts and the monthly stats. Both `balance`
and `available` reuse one result per account. Requesting transactions adds
one batched query per distinct limit.


## Database initialization

Chosen: a one-off `migrate` service runs `prisma migrate deploy`; the app
replicas start only after it exits successfully; the demo data stays a
migration, as in the template (`docker-compose.yml`, `migrate` stage in
`Dockerfile`).

I didn't want every replica to need the Prisma CLI or compete to migrate
the same database. Once PostgreSQL is healthy, the single `migrate` service
runs `prisma migrate deploy`. Compose starts both replicas only if that
job succeeds. A second run skips migrations Prisma has already recorded,
including the seed.
For multiple deployments sharing a database, I'd serialize the migration
jobs in CI and require a successful run before each rollout.


## Dockerfile

Chosen: multi-stage build; the final image has production dependencies and
`dist` and runs as `node`: about 340 MB unpacked, 97 MB compressed, healthy
about a second after start (`Dockerfile`).

The app runs `node dist/main.js` as the unprivileged `node` user on
`node:24-alpine`. It needs `package.json` for ES modules, the compiled
app and generated Prisma client in `dist`, and production dependencies.
Separate build and migration stages keep the compiler and the Prisma CLI
out of both replicas. The recorded sizes are about 340 MB unpacked and
97 MB compressed, and the app passed the database health check about a
second after start. I'd measure the image pull separately before switching
base images to improve cold starts.


## Template conventions

Chosen: skills rewritten to describe the code as it is, `decisions` kept
unchanged (`.claude/skills`, `AGENTS.md`).

I kept strict TypeScript, tests under `tests/` and the rule to add new
migrations so existing databases can upgrade. The seed's small deposits
show why I dropped the advice to use floats. I also dropped process locks
and the local balance cache because one replica can't see the other's
locks or invalidate its cache. I corrected the documented port from 3917
to 3000 to match Nest and nginx. I removed the GitLab changelog trailer
because nothing in this GitHub project reads it.


## What I delegated

Chosen: Claude Code helped with implementation and tests. Codex helped with review and documentation.

I chose decimal amounts and a PostgreSQL row lock on the account being
debited. Claude Code helped implement those decisions and write tests.
Codex drafted these explanations and ran the checks against PostgreSQL 19,
using a local database in place of the test container. In the concurrency
test, two app instances received 30 requests to withdraw 10.00 each from
an account holding 100.00. Ten succeeded, twenty returned
`INSUFFICIENT_FUNDS` and the final balance was zero.


## User lookup

Chosen: exact, case-sensitive match on `name`, which is now unique
(`prisma/migrations/20261218081356_add_wallet_indexes`).

The seed gives `Alice` and `alice` different wallets, with user IDs 1 and
4. Ignoring case gives two matches for `Alice`, and a prefix search also
picks up `Alice Jr`. With the unique index, an exact lookup returns one
user or `null`. If names became editable display names, I'd use a stable
ID for the wallet and offer name search separately.


## Ledger constraints

Chosen: rows referenced by transactions can't be deleted; CHECKs on positive
amounts and on transfers to the same account
(`prisma/migrations/20261218081354_tighten_transaction_constraints`).

If account 101 disappeared under `ON DELETE SET NULL`, transfer 6 to
account 102 would suddenly look like a deposit and inflate Alice's income.
Deleting a parent payment would also leave a refund without its original
category. I used `RESTRICT` to preserve those links and would close an
account by marking it inactive. The database requires a positive amount
because the endpoints already define direction, and it rejects transfers
back to the same account because no money changes hands. These checks
apply even to inserts outside the API.


## Errors

Chosen: expected wallet errors carry an `extensions.code` such as
`TRY_AGAIN` (`src/wallet/wallet.errors.ts`). Apollo keeps its own validation
codes, including `GRAPHQL_VALIDATION_FAILED` for an invalid inline amount.
The server logs unexpected resolver errors once and replaces the message
for `INTERNAL_SERVER_ERROR` with "Internal server error"
(`src/app.module.ts`, `src/common/graphql-exception.filter.ts`).

A client can ask for a smaller withdrawal on `INSUFFICIENT_FUNDS` or
offer a retry on `TRY_AGAIN` after a lock timeout. Using
`extensions.code` means changing the wording won't break that logic.
An unexpected database error can include a hostname or query details,
so the server logs it once and the client sees `Internal server error`.
I'd add a specific code when there's a safe action the client can take.


## Authentication

Chosen: none; anyone who reaches the API can move money between any
accounts, and the Sandbox and introspection stay on in production
(`README.md`, `src/app.module.ts`).

The exercise doesn't define client identities, and the reviewer needs to
query all three wallets from the Sandbox. I left authentication out for
the demo, which means anyone who can reach the API can read balances and
move other people's money. Before exposing it, I'd verify the caller's
identity, scope reads to their accounts and check permission to debit the
source account inside the transaction. I'd also disable the public Sandbox
and restrict introspection in production.
