---
name: nestjs-graphql
description: GraphQL conventions for this project (NestJS, Apollo, code-first). Use when configuring GraphQLModule, writing resolvers, object types, inputs, or anything that changes the GraphQL schema.
---

# GraphQL

## Setup

Code-first. Give every numeric field an explicit type: `@Field(() => Int)`
for ids and counts, `@Field(() => Money)` for amounts. Money is never a
`Float` or an `Int`.

Errors the client can act on are `GraphQLError`s with an
`extensions.code` (see `wallet.errors.ts`); anything else is masked as
"Internal server error" and logged once by `formatError`.
`GraphQLExceptionFilter` keeps Nest from logging resolver errors itself.

## Loading nested data

- `user(name)` loads only the user. `accounts`, `balance`, `available`,
  `transactions` and `monthlyStats` are `@ResolveField`s backed by the
  DataLoaders from `wallet.loaders.ts`, which are created per request in
  the GraphQL context. A field the client did not ask for costs no query.
- A loader turns all keys of one level into one SQL statement. Sums and
  stats are computed in SQL, not by loading rows into TypeScript.
